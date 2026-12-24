//! EvenCut: a shared account for two 50/50 partners, with a fair way out.
//!
//! One partner names a price. The other sells their half at that price or buys
//! the first partner's half at the same price, if they like with a backer's
//! money. Silence means sell. The full rules are in `docs/CONTRACT.md`.
#![no_std]

mod account;
mod error;
mod events;
mod storage;
mod types;

#[cfg(test)]
extern crate std;
#[cfg(test)]
mod test;

use soroban_sdk::{contract, contractimpl, Address, Env};

use account::{add, ensure, sub, Account};
use storage::{Books, Config};

pub use error::Error;
pub use types::{Info, Payment, Pledge, State, Terms};
use types::{Lien, Offer};

const MIN_WINDOW: u64 = 60 * 60;
const MAX_WINDOW: u64 = 90 * 24 * 60 * 60;
const MAX_SHARE_BPS: u32 = 10_000;
/// Ordinary Stellar accounts cannot hold more than an `i64`. After a buy the
/// offerer is owed twice the price plus half of the joint money, in one claim.
const MAX_PRICE: i128 = i64::MAX as i128 / 4;

#[contract]
pub struct EvenCut;

#[contractimpl]
impl EvenCut {
    /// Opens the account. `answer_window` is how many seconds an offer stays open.
    pub fn __constructor(
        env: Env,
        founder: Address,
        partner: Address,
        token: Address,
        answer_window: u64,
    ) -> Result<(), Error> {
        let this = env.current_contract_address();
        ensure(
            founder != partner && founder != this && partner != this,
            Error::InvalidOwner,
        )?;
        ensure(
            (MIN_WINDOW..=MAX_WINDOW).contains(&answer_window),
            Error::InvalidWindow,
        )?;
        founder.require_auth();

        events::Opened {
            founder: founder.clone(),
            partner: partner.clone(),
            token: token.clone(),
            answer_window,
        }
        .publish(&env);
        let config = Config {
            founder,
            partner,
            token,
            answer_window,
        };
        let books = Books {
            state: State::Pending,
            cash: 0,
            locked: 0,
            pledged: 0,
            owed: 0,
            payment_count: 0,
            owner: None,
        };
        storage::create(&env, &config, &books);
        Ok(())
    }

    /// The partner accepts, and from here both must approve payments.
    pub fn join(env: Env) -> Result<(), Error> {
        let mut account = Account::load(&env)?;
        account.require_state(State::Pending)?;
        let partner = account.config.partner.clone();
        partner.require_auth();
        account.sync()?;

        account.books.state = State::Active;
        events::Joined { partner }.publish(&env);
        account.save();
        Ok(())
    }

    /// Sets money that arrived before the partner joined aside for the founder.
    pub fn reclaim(env: Env) -> Result<(), Error> {
        let mut account = Account::load(&env)?;
        account.require_state(State::Pending)?;
        let founder = account.config.founder.clone();
        founder.require_auth();
        account.sync()?;

        let amount = account.books.cash;
        ensure(amount > 0, Error::NothingOwed)?;
        account.take_cash(amount)?;
        account.credit(&founder, amount)?;
        events::Reclaimed { founder, amount }.publish(&env);
        account.save();
        Ok(())
    }

    /// Proposes a payment from the joint money and returns its id.
    pub fn propose(env: Env, by: Address, to: Address, amount: i128) -> Result<u32, Error> {
        let mut account = Account::load(&env)?;
        account.require_state(State::Active)?;
        account.other_owner(&by)?;
        by.require_auth();
        ensure(amount > 0, Error::InvalidAmount)?;
        require_outside(&env, &to)?;
        account.sync()?;

        let id = account.books.payment_count;
        account.books.payment_count = id.checked_add(1).ok_or(Error::Overflow)?;
        let payment = Payment {
            proposer: by.clone(),
            to: to.clone(),
            amount,
        };
        storage::set_payment(&env, id, &payment);
        events::PaymentProposed { id, by, to, amount }.publish(&env);
        account.save();
        Ok(id)
    }

    /// The other owner approves a proposed payment, which is then paid.
    pub fn approve(env: Env, by: Address, id: u32) -> Result<(), Error> {
        let mut account = Account::load(&env)?;
        account.require_state(State::Active)?;
        account.other_owner(&by)?;
        by.require_auth();
        let payment = storage::payment(&env, id).ok_or(Error::PaymentNotFound)?;
        ensure(payment.proposer != by, Error::OwnProposal)?;
        account.sync()?;

        let Payment { to, amount, .. } = payment;
        account.take_cash(amount)?;
        storage::clear_payment(&env, id);
        account.pay(&to, amount)?;
        events::PaymentApproved { id, by, to, amount }.publish(&env);
        account.save();
        Ok(())
    }

    /// Either owner withdraws a proposed payment.
    pub fn cancel_payment(env: Env, by: Address, id: u32) -> Result<(), Error> {
        let mut account = Account::load(&env)?;
        account.require_state(State::Active)?;
        account.other_owner(&by)?;
        by.require_auth();
        ensure(storage::payment(&env, id).is_some(), Error::PaymentNotFound)?;
        account.sync()?;

        storage::clear_payment(&env, id);
        events::PaymentCancelled { id, by }.publish(&env);
        account.save();
        Ok(())
    }

    /// Names a price for half of the business and locks that much money.
    pub fn offer(env: Env, by: Address, price: i128) -> Result<(), Error> {
        let mut account = Account::load(&env)?;
        account.require_state(State::Active)?;
        let answerer = account.other_owner(&by)?;
        by.require_auth();
        ensure(price > 0 && price <= MAX_PRICE, Error::InvalidAmount)?;
        account.sync()?;

        // The joint money is shared out first, so the price is only for the business.
        account.split_cash(&by, &answerer)?;
        account.pull(&by, price)?;
        account.books.locked = price;
        let deadline = env
            .ledger()
            .timestamp()
            .checked_add(account.config.answer_window)
            .ok_or(Error::Overflow)?;
        events::Offered {
            offerer: by.clone(),
            price,
            deadline,
        }
        .publish(&env);
        storage::set_offer(
            &env,
            &Offer {
                offerer: by,
                answerer,
                price,
                deadline,
            },
        );
        account.books.state = State::Offered;
        account.save();
        Ok(())
    }

    /// A backer puts up money for the answerer, in return for a share of future income.
    pub fn pledge(
        env: Env,
        backer: Address,
        amount: i128,
        share_bps: u32,
        cap: i128,
    ) -> Result<(), Error> {
        let mut account = Account::load(&env)?;
        let offer = account.answerable_offer()?;
        backer.require_auth();
        ensure(
            account.other_owner(&backer).is_err(),
            Error::OwnerCannotPledge,
        )?;
        ensure(
            storage::pledge(&env, &backer).is_none(),
            Error::PledgeExists,
        )?;
        ensure(amount > 0 && amount <= offer.price, Error::InvalidAmount)?;
        ensure(
            (1..=MAX_SHARE_BPS).contains(&share_bps) && cap > 0,
            Error::InvalidTerms,
        )?;
        account.sync()?;

        account.pull(&backer, amount)?;
        account.books.pledged = add(account.books.pledged, amount)?;
        let pledge = Pledge {
            amount,
            share_bps,
            cap,
        };
        storage::set_pledge(&env, &backer, &pledge);
        events::Pledged {
            backer,
            amount,
            share_bps,
            cap,
        }
        .publish(&env);
        account.save();
        Ok(())
    }

    /// Returns an unused pledge. Only after settling: a pledge is firm until then.
    pub fn unpledge(env: Env, backer: Address) -> Result<(), Error> {
        let mut account = Account::load(&env)?;
        account.require_state(State::Settled)?;
        backer.require_auth();
        let amount = storage::pledge(&env, &backer)
            .ok_or(Error::PledgeNotFound)?
            .amount;
        account.sync()?;

        account.books.pledged = sub(account.books.pledged, amount)?;
        storage::clear_pledge(&env, &backer);
        account.pay(&backer, amount)?;
        events::Unpledged { backer, amount }.publish(&env);
        account.save();
        Ok(())
    }

    /// The answerer sells their half at the offered price.
    ///
    /// Naming `price` keeps a signature for one offer from being used on another.
    pub fn sell(env: Env, price: i128) -> Result<(), Error> {
        let mut account = Account::load(&env)?;
        let offer = account.answerable_offer()?;
        offer.answerer.require_auth();
        ensure(price == offer.price, Error::TermsMismatch)?;
        account.sync()?;

        account.settle_sale(&offer, false)?;
        account.save();
        Ok(())
    }

    /// The answerer buys the offerer's half at the offered price.
    ///
    /// `price` must be the offer's, as in `sell`. `terms` names the backer to use
    /// and must match their pledge exactly.
    pub fn buy(env: Env, price: i128, terms: Option<Terms>) -> Result<(), Error> {
        let mut account = Account::load(&env)?;
        let offer = account.answerable_offer()?;
        offer.answerer.require_auth();
        ensure(price == offer.price, Error::TermsMismatch)?;
        account.sync()?;

        let mut own_part = offer.price;
        let mut lien = None;
        if let Some(terms) = terms {
            let pledge = storage::pledge(&env, &terms.backer).ok_or(Error::PledgeNotFound)?;
            let agreed = Pledge {
                amount: terms.amount,
                share_bps: terms.share_bps,
                cap: terms.cap,
            };
            ensure(pledge == agreed, Error::TermsMismatch)?;
            own_part = sub(offer.price, pledge.amount)?;
            account.books.pledged = sub(account.books.pledged, pledge.amount)?;
            storage::clear_pledge(&env, &terms.backer);
            lien = Some(Lien {
                backer: terms.backer,
                share_bps: pledge.share_bps,
                cap: pledge.cap,
                paid: 0,
            });
        }
        account.pull(&offer.answerer, own_part)?;
        account.settle_purchase(&offer, lien)?;
        account.save();
        Ok(())
    }

    /// Ends an unanswered offer as a sale. Anyone can call this after the deadline.
    pub fn expire(env: Env) -> Result<(), Error> {
        let mut account = Account::load(&env)?;
        let offer = account.open_offer()?;
        ensure(account.is_past(&offer), Error::OfferStillOpen)?;
        account.sync()?;

        account.settle_sale(&offer, true)?;
        account.save();
        Ok(())
    }

    /// Sends `who` everything set aside for them. Anyone can call this.
    pub fn claim(env: Env, who: Address) -> Result<(), Error> {
        let mut account = Account::load(&env)?;
        account.sync()?;

        let amount = account.take_owed(&who)?;
        account.pay(&who, amount)?;
        events::Claimed { who, amount }.publish(&env);
        account.save();
        Ok(())
    }

    /// The final owner takes money out.
    pub fn withdraw(env: Env, to: Address, amount: i128) -> Result<(), Error> {
        let mut account = Account::load(&env)?;
        account.require_state(State::Settled)?;
        let owner = account.books.owner.clone().ok_or(Error::WrongState)?;
        owner.require_auth();
        ensure(amount > 0, Error::InvalidAmount)?;
        require_outside(&env, &to)?;
        account.sync()?;

        account.take_cash(amount)?;
        account.pay(&to, amount)?;
        events::Withdrawn { to, amount }.publish(&env);
        account.save();
        Ok(())
    }

    /// Books any income that has arrived. Anyone can call this.
    pub fn sync(env: Env) -> Result<(), Error> {
        let mut account = Account::load(&env)?;
        account.sync()?;
        account.save();
        Ok(())
    }

    /// Everything about the account in one read.
    pub fn info(env: Env) -> Result<Info, Error> {
        Account::load(&env)?.info()
    }

    /// Money set aside for `who`, not counting income still to be booked.
    pub fn owed(env: Env, who: Address) -> i128 {
        storage::owed(&env, &who)
    }

    /// The unused pledge of `who`, if any.
    pub fn pledge_of(env: Env, who: Address) -> Option<Pledge> {
        storage::pledge(&env, &who)
    }

    /// An open payment proposal, if `id` is one.
    pub fn payment(env: Env, id: u32) -> Option<Payment> {
        storage::payment(&env, id)
    }
}

/// Paying this contract from itself would count the same money as new income.
fn require_outside(env: &Env, to: &Address) -> Result<(), Error> {
    ensure(
        *to != env.current_contract_address(),
        Error::InvalidRecipient,
    )
}
