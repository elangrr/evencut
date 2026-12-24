//! A small Stellar network for tests: real accounts, a real asset contract and
//! real signatures. Nothing here uses `mock_all_auths`.

use std::{cell::Cell, rc::Rc, string::ToString, vec, vec::Vec as StdVec};

use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{
    testutils::{EnvTestConfig, IssuerFlags, Ledger as _, MockAuthContract, StellarAssetContract},
    token::{StellarAssetClient, TokenClient},
    xdr::{self, WriteXdr},
    Address, BytesN, ContractExecutable, Env, IntoVal, Symbol, TryFromVal, Val, Vec,
};

use crate::{storage, Error, EvenCut, EvenCutClient, Info, State, Terms};

pub const WINDOW: u64 = 3_600;
pub const START: u64 = 1_800_000_000;
/// What everyone holds at the start.
pub const PURSE: i128 = 1_000_000;

/// The cast. The numbers index `World::people`.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(usize)]
pub enum Who {
    /// Founder.
    Ana = 0,
    /// Partner.
    Ben = 1,
    /// Backer.
    Citra = 2,
    /// Another backer.
    Dewi = 3,
    /// Has no role.
    Eve = 4,
    /// A customer, and a supplier who gets paid.
    Shop = 5,
}

pub use Who::*;

pub const EVERYONE: [Who; 6] = [Ana, Ben, Citra, Dewi, Eve, Shop];

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Deal {
    pub backer: Who,
    pub amount: i128,
    pub share_bps: u32,
    pub cap: i128,
}

/// Every call that changes something.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Action {
    Join,
    Reclaim,
    Propose {
        by: Who,
        to: Who,
        amount: i128,
    },
    Approve {
        by: Who,
        id: u32,
    },
    CancelPayment {
        by: Who,
        id: u32,
    },
    Offer {
        by: Who,
        price: i128,
    },
    Pledge(Deal),
    Unpledge {
        backer: Who,
    },
    Sell {
        price: i128,
    },
    Buy {
        price: i128,
        terms: Option<Deal>,
    },
    Expire,
    Claim {
        who: Who,
    },
    Withdraw {
        to: Who,
        amount: i128,
    },
    Sync,
    /// A plain token transfer to the account.
    PayIn {
        from: Who,
        amount: i128,
    },
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Failure {
    /// The contract said no, with a reason.
    Refused(Error),
    /// The network said no: a signature is missing or wrong.
    Aborted,
}

pub type Outcome = Result<(), Failure>;

pub fn refused(error: Error) -> Outcome {
    Err(Failure::Refused(error))
}

pub const UNSIGNED: Outcome = Err(Failure::Aborted);

/// Ways a real account can stop accepting the token.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Line {
    Working,
    /// The issuer froze it.
    Frozen,
    /// The holder lowered its limit to the current balance, so nothing more fits.
    Full,
}

pub struct Person {
    pub address: Address,
    /// None for a contract wallet, whose own code accepts any signature.
    key: Option<SigningKey>,
}

/// One contract call, ready to sign and send.
struct Call {
    target: Address,
    function: &'static str,
    args: Vec<Val>,
    /// Tokens the call pulls from its signer, who must sign for that too.
    pulled: i128,
}

pub struct World {
    pub env: Env,
    pub asset: StellarAssetContract,
    pub contract: Address,
    pub people: StdVec<Person>,
    nonce: Cell<i64>,
}

impl World {
    /// Everyone has a real Stellar account. The account is open, and Ben has not joined.
    pub fn new() -> Self {
        Self::with(WINDOW, &[])
    }

    /// As `new`, but with this answer window, and some people who never opened a trustline.
    pub fn with(window: u64, without_line: &[Who]) -> Self {
        let world = Self::build(true, window);
        for who in EVERYONE {
            if !without_line.contains(&who) {
                world.write_trustline(who, PURSE, i64::MAX.into(), true);
            }
        }
        world
    }

    /// Everyone uses a contract wallet, whose balance may exceed 64 bits.
    pub fn with_contract_wallets() -> Self {
        Self::build(false, WINDOW)
    }

    fn build(real_accounts: bool, window: u64) -> Self {
        let env = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        env.cost_estimate().budget().reset_unlimited();
        env.ledger().set_timestamp(START);
        let admin = env.register(MockAuthContract, ());
        let asset = env.register_stellar_asset_contract_v2(admin);
        asset.issuer().set_flag(IssuerFlags::RevocableFlag);

        let people = EVERYONE
            .iter()
            .map(|who| {
                if real_accounts {
                    let key = SigningKey::from_bytes(&[*who as u8 + 1; 32]);
                    let address = create_account(&env, &key);
                    Person {
                        address,
                        key: Some(key),
                    }
                } else {
                    Person {
                        address: env.register(MockAuthContract, ()),
                        key: None,
                    }
                }
            })
            .collect::<StdVec<_>>();
        let contract = env.register(
            EvenCut,
            (
                &people[Ana as usize].address,
                &people[Ben as usize].address,
                asset.address(),
                window,
            ),
        );
        Self {
            env,
            asset,
            contract,
            people,
            nonce: Cell::new(1),
        }
    }

    /// Ben has joined and the account holds `cash`, not yet booked.
    pub fn active(cash: i128) -> Self {
        let world = Self::new();
        world.ok(Ben, Action::Join);
        world.pay_in(cash);
        world
    }

    /// Ana has offered `price`.
    pub fn offered(cash: i128, price: i128) -> Self {
        let world = Self::active(cash);
        world.ok(Ana, Action::Offer { by: Ana, price });
        world
    }

    /// Ben bought at 1,000 with this deal. The books hold no cash.
    pub fn bought_with(deal: Deal) -> Self {
        let world = Self::offered(0, 1_000);
        world.ok(deal.backer, Action::Pledge(deal));
        world.ok(
            Ben,
            Action::Buy {
                price: 1_000,
                terms: Some(deal),
            },
        );
        world
    }

    // Acting

    /// Runs `action` signed by `signer` and by nobody else.
    pub fn act(&self, signer: Who, action: Action) -> Outcome {
        self.act_signed_by(Some(signer), action)
    }

    pub fn act_unsigned(&self, action: Action) -> Outcome {
        self.act_signed_by(None, action)
    }

    #[track_caller]
    pub fn ok(&self, signer: Who, action: Action) {
        assert_eq!(self.act(signer, action), Ok(()), "{signer:?} {action:?}");
    }

    #[track_caller]
    pub fn refuses(&self, signer: Who, action: Action, error: Error) {
        assert_eq!(
            self.act(signer, action),
            refused(error),
            "{signer:?} {action:?}"
        );
    }

    /// The customer pays the account directly.
    pub fn pay_in(&self, amount: i128) {
        if amount > 0 {
            self.ok(Shop, Action::PayIn { from: Shop, amount });
        }
    }

    fn act_signed_by(&self, signer: Option<Who>, action: Action) -> Outcome {
        let call = self.describe(action);
        self.run(signer.map(|signer| self.sign(signer, &call)), call)
    }

    /// Runs `action` with a valid signature that was given for `signed` instead.
    pub fn act_with_signature_for(&self, signer: Who, signed: Action, action: Action) -> Outcome {
        let signature = self.sign(signer, &self.describe(signed));
        self.run(Some(signature), self.describe(action))
    }

    /// Calls the contract with arguments that `Action` cannot express.
    pub fn call(&self, signer: Who, function: &'static str, args: Vec<Val>) -> Outcome {
        let call = Call {
            target: self.contract.clone(),
            function,
            args,
            pulled: 0,
        };
        self.run(Some(self.sign(signer, &call)), call)
    }

    /// Opens a second account the way the network does, with real signature checks.
    ///
    /// `signed` holds who signs and the people and window they sign for.
    pub fn open(
        &self,
        signed: Option<(Who, [Who; 2], u64)>,
        [founder, partner]: [Who; 2],
        window: u64,
    ) -> Option<Address> {
        let salt = BytesN::from_array(&self.env, &[self.nonce.get() as u8; 32]);
        let code = self.env.upload(EvenCut);
        let args = |[founder, partner]: [Who; 2], window: u64| -> Vec<Val> {
            let token = self.asset.address();
            (self.address(founder), self.address(partner), token, window).into_val(&self.env)
        };
        let args_used = args([founder, partner], window);
        // Any contract may act as the deployer, so only the constructor asks for a signature.
        let deploy = || {
            let deployer = self.env.deployer().with_current_contract(salt.clone());
            (deployer.deployed_address(), deployer)
        };
        let target = self.env.as_contract(&self.contract, || deploy().0);
        let signature = signed.map(|(signer, people, window)| {
            let call = Call {
                target: target.clone(),
                function: "__constructor",
                args: args(people, window),
                pulled: 0,
            };
            self.sign(signer, &call)
        });
        self.env.set_auths(signature.as_slice());
        let opened = self
            .env
            .try_as_contract::<_, soroban_sdk::Error>(&self.contract, || {
                deploy()
                    .1
                    .deploy_contract(ContractExecutable::Wasm(code), args_used)
            });
        opened.ok()
    }

    fn run(&self, signature: Option<xdr::SorobanAuthorizationEntry>, call: Call) -> Outcome {
        self.env.set_auths(signature.as_slice());
        let result = self.env.try_invoke_contract::<Val, Error>(
            &call.target,
            &Symbol::new(&self.env, call.function),
            call.args,
        );
        match result {
            Ok(_) => Ok(()),
            // The token's own error codes would be misread as ours.
            Err(Ok(error)) if call.target == self.contract => refused(error),
            Err(_) => Err(Failure::Aborted),
        }
    }

    fn describe(&self, action: Action) -> Call {
        let env = &self.env;
        let at = |who: Who| self.address(who);
        let (function, args, pulled): (_, Vec<Val>, _) = match action {
            Action::Join => ("join", Vec::new(env), 0),
            Action::Reclaim => ("reclaim", Vec::new(env), 0),
            Action::Propose { by, to, amount } => {
                ("propose", (at(by), at(to), amount).into_val(env), 0)
            }
            Action::Approve { by, id } => ("approve", (at(by), id).into_val(env), 0),
            Action::CancelPayment { by, id } => ("cancel_payment", (at(by), id).into_val(env), 0),
            Action::Offer { by, price } => ("offer", (at(by), price).into_val(env), price),
            Action::Pledge(deal) => (
                "pledge",
                (at(deal.backer), deal.amount, deal.share_bps, deal.cap).into_val(env),
                deal.amount,
            ),
            Action::Unpledge { backer } => ("unpledge", (at(backer),).into_val(env), 0),
            Action::Sell { price } => ("sell", (price,).into_val(env), 0),
            Action::Buy { price, terms: deal } => {
                let terms = deal.map(|deal| Terms {
                    backer: at(deal.backer),
                    amount: deal.amount,
                    share_bps: deal.share_bps,
                    cap: deal.cap,
                });
                let backed = deal.map_or(0, |deal| deal.amount);
                (
                    "buy",
                    (price, terms).into_val(env),
                    price.saturating_sub(backed),
                )
            }
            Action::Expire => ("expire", Vec::new(env), 0),
            Action::Claim { who } => ("claim", (at(who),).into_val(env), 0),
            Action::Withdraw { to, amount } => ("withdraw", (at(to), amount).into_val(env), 0),
            Action::Sync => ("sync", Vec::new(env), 0),
            Action::PayIn { from, amount } => {
                let args = (at(from), &self.contract, amount).into_val(env);
                return Call {
                    target: self.asset.address(),
                    function: "transfer",
                    args,
                    pulled: 0,
                };
            }
        };
        Call {
            target: self.contract.clone(),
            function,
            args,
            pulled,
        }
    }

    /// One signature for exactly this call and, if money is pulled, that transfer.
    fn sign(&self, signer: Who, call: &Call) -> xdr::SorobanAuthorizationEntry {
        let person = &self.people[signer as usize];
        let sub_invocations = if call.pulled > 0 {
            let args = (&person.address, &self.contract, call.pulled).into_val(&self.env);
            vec![self.invocation(&self.asset.address(), "transfer", &args, vec![])]
        } else {
            vec![]
        };
        let root_invocation =
            self.invocation(&call.target, call.function, &call.args, sub_invocations);
        let nonce = self.nonce.replace(self.nonce.get() + 1);
        let expiration = self.env.ledger().sequence() + 100;
        let signature = match &person.key {
            None => xdr::ScVal::Void,
            Some(key) => {
                let preimage = xdr::HashIdPreimage::SorobanAuthorization(
                    xdr::HashIdPreimageSorobanAuthorization {
                        network_id: xdr::Hash(self.env.ledger().network_id().to_array()),
                        nonce,
                        signature_expiration_ledger: expiration,
                        invocation: root_invocation.clone(),
                    },
                );
                let bytes = preimage.to_xdr(xdr::Limits::none()).unwrap();
                let bytes = soroban_sdk::Bytes::from_slice(&self.env, &bytes);
                let hash = self.env.crypto().sha256(&bytes).to_array();
                account_signature(key, &hash)
            }
        };
        xdr::SorobanAuthorizationEntry {
            credentials: xdr::SorobanCredentials::Address(xdr::SorobanAddressCredentials {
                address: xdr::ScAddress::from(&person.address),
                nonce,
                signature_expiration_ledger: expiration,
                signature,
            }),
            root_invocation,
        }
    }

    fn invocation(
        &self,
        target: &Address,
        function: &str,
        args: &Vec<Val>,
        sub_invocations: StdVec<xdr::SorobanAuthorizedInvocation>,
    ) -> xdr::SorobanAuthorizedInvocation {
        let args: StdVec<_> = args
            .iter()
            .map(|arg| xdr::ScVal::try_from_val(&self.env, &arg).unwrap())
            .collect();
        xdr::SorobanAuthorizedInvocation {
            function: xdr::SorobanAuthorizedFunction::ContractFn(xdr::InvokeContractArgs {
                contract_address: xdr::ScAddress::from(target),
                function_name: function.to_string().try_into().unwrap(),
                args: args.try_into().unwrap(),
            }),
            sub_invocations: sub_invocations.try_into().unwrap(),
        }
    }

    // Time

    pub fn set_time(&self, time: u64) {
        self.env.ledger().set_timestamp(time);
    }

    pub fn advance_ledgers(&self, count: u32) {
        let now = self.env.ledger().sequence();
        self.env.ledger().set_sequence_number(now + count);
    }

    /// Moves to the first second at which an open offer can be expired.
    pub fn pass_deadline(&self) {
        self.set_time(self.info().deadline + 1);
    }

    // Reading

    pub fn client(&self) -> EvenCutClient<'_> {
        EvenCutClient::new(&self.env, &self.contract)
    }

    pub fn address(&self, who: Who) -> Address {
        self.people[who as usize].address.clone()
    }

    pub fn info(&self) -> Info {
        self.client().info()
    }

    pub fn state(&self) -> State {
        self.info().state
    }

    pub fn owed(&self, who: Who) -> i128 {
        self.client().owed(&self.address(who))
    }

    /// What each person is owed and has pledged, read in one go to keep the random test fast.
    pub fn everyones_money(&self) -> [(i128, i128); 6] {
        self.env.as_contract(&self.contract, || {
            EVERYONE.map(|who| {
                let address = self.address(who);
                let pledged = storage::pledge(&self.env, &address).map_or(0, |p| p.amount);
                (storage::owed(&self.env, &address), pledged)
            })
        })
    }

    /// Tokens the contract really holds.
    pub fn held(&self) -> i128 {
        TokenClient::new(&self.env, &self.asset.address()).balance(&self.contract)
    }

    /// Tokens in a person's own hands.
    pub fn purse(&self, who: Who) -> i128 {
        match &self.people[who as usize].key {
            Some(_) => self
                .read_trustline(who)
                .map_or(0, |line| i128::from(line.balance)),
            None => TokenClient::new(&self.env, &self.asset.address()).balance(&self.address(who)),
        }
    }

    // The token

    /// Creates tokens. Works for contract wallets and for the contract itself.
    pub fn mint(&self, to: &Address, amount: i128) {
        let token = StellarAssetClient::new(&self.env, &self.asset.address());
        let admin = token.admin();
        let args = (to, amount).into_val(&self.env);
        let entry = xdr::SorobanAuthorizationEntry {
            credentials: xdr::SorobanCredentials::Address(xdr::SorobanAddressCredentials {
                address: xdr::ScAddress::from(&admin),
                nonce: self.nonce.replace(self.nonce.get() + 1),
                signature_expiration_ledger: self.env.ledger().sequence() + 100,
                signature: xdr::ScVal::Void,
            }),
            root_invocation: self.invocation(&self.asset.address(), "mint", &args, vec![]),
        };
        self.env.set_auths(&[entry]);
        token.mint(to, &amount);
    }

    pub fn set_line(&self, who: Who, line: Line) {
        let balance = self.purse(who);
        match line {
            Line::Working => self.write_trustline(who, balance, i64::MAX as i128, true),
            Line::Frozen => self.write_trustline(who, balance, i64::MAX as i128, false),
            Line::Full => self.write_trustline(who, balance, balance, true),
        }
    }

    /// Gives `who` this many tokens in a working trustline.
    pub fn set_purse(&self, who: Who, amount: i128) {
        self.write_trustline(who, amount, i64::MAX.into(), true);
    }

    /// Makes `who` a new account that has never had a trustline.
    pub fn without_trustline(&mut self, who: Who) {
        let key = SigningKey::from_bytes(&[who as u8 + 101; 32]);
        self.people[who as usize] = Person {
            address: create_account(&self.env, &key),
            key: Some(key),
        };
    }

    fn trustline_key(&self, who: Who) -> Rc<xdr::LedgerKey> {
        Rc::new(xdr::LedgerKey::Trustline(xdr::LedgerKeyTrustLine {
            account_id: self.account_id(who),
            asset: self.trustline_asset(),
        }))
    }

    fn trustline_asset(&self) -> xdr::TrustLineAsset {
        match self.asset.asset() {
            xdr::Asset::CreditAlphanum4(asset) => xdr::TrustLineAsset::CreditAlphanum4(asset),
            other => panic!("unexpected asset {other:?}"),
        }
    }

    fn account_id(&self, who: Who) -> xdr::AccountId {
        account_id(self.people[who as usize].key.as_ref().unwrap())
    }

    fn read_trustline(&self, who: Who) -> Option<xdr::TrustLineEntry> {
        let entry = self.env.host().get_ledger_entry(&self.trustline_key(who));
        entry.unwrap().map(|(entry, _)| match &entry.data {
            xdr::LedgerEntryData::Trustline(line) => line.clone(),
            other => panic!("unexpected entry {other:?}"),
        })
    }

    // Changing a trustline is a classic Stellar operation, so tests write the ledger entry itself.
    fn write_trustline(&self, who: Who, balance: i128, limit: i128, authorized: bool) {
        let line = xdr::LedgerEntryData::Trustline(xdr::TrustLineEntry {
            account_id: self.account_id(who),
            asset: self.trustline_asset(),
            balance: balance.try_into().unwrap(),
            limit: limit.try_into().unwrap(),
            flags: authorized.into(),
            ext: xdr::TrustLineEntryExt::V0,
        });
        write_entry(&self.env, &self.trustline_key(who), line);
    }
}

fn account_id(key: &SigningKey) -> xdr::AccountId {
    let public = key.verifying_key().to_bytes();
    xdr::AccountId(xdr::PublicKey::PublicKeyTypeEd25519(xdr::Uint256(public)))
}

fn create_account(env: &Env, key: &SigningKey) -> Address {
    let id = account_id(key);
    let entry_key = xdr::LedgerKey::Account(xdr::LedgerKeyAccount {
        account_id: id.clone(),
    });
    let account = xdr::LedgerEntryData::Account(xdr::AccountEntry {
        account_id: id.clone(),
        balance: 100_0000000,
        seq_num: xdr::SequenceNumber(0),
        num_sub_entries: 0,
        inflation_dest: None,
        flags: 0,
        home_domain: Default::default(),
        thresholds: xdr::Thresholds([1; 4]),
        signers: Default::default(),
        ext: xdr::AccountEntryExt::V0,
    });
    write_entry(env, &Rc::new(entry_key), account);
    Address::try_from_val(env, &xdr::ScVal::Address(xdr::ScAddress::Account(id))).unwrap()
}

fn write_entry(env: &Env, key: &Rc<xdr::LedgerKey>, data: xdr::LedgerEntryData) {
    let entry = xdr::LedgerEntry {
        last_modified_ledger_seq: 0,
        data,
        ext: xdr::LedgerEntryExt::V0,
    };
    env.host()
        .add_ledger_entry(key, &Rc::new(entry), None)
        .unwrap();
}

/// A signature in the form Stellar accounts expect: `[{ public_key, signature }]`.
fn account_signature(key: &SigningKey, hash: &[u8; 32]) -> xdr::ScVal {
    let field = |name: &str, bytes: &[u8]| xdr::ScMapEntry {
        key: xdr::ScVal::Symbol(name.try_into().unwrap()),
        val: xdr::ScVal::Bytes(bytes.to_vec().try_into().unwrap()),
    };
    let signature = key.sign(hash).to_bytes();
    let fields = vec![
        field("public_key", key.verifying_key().as_bytes()),
        field("signature", &signature),
    ];
    let map = xdr::ScVal::Map(Some(xdr::ScMap(fields.try_into().unwrap())));
    xdr::ScVal::Vec(Some(xdr::ScVec(vec![map].try_into().unwrap())))
}
