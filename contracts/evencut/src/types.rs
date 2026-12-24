use soroban_sdk::{contracttype, Address};

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum State {
    /// The partner has not joined yet.
    Pending = 0,
    Active = 1,
    /// One partner has named a price and the other must answer.
    Offered = 2,
    /// One person owns the account. Final.
    Settled = 3,
}

/// The one offer an account can have. Kept after settling, as a record.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Offer {
    pub offerer: Address,
    pub answerer: Address,
    pub price: i128,
    /// Last second at which the answerer can still sell or buy.
    pub deadline: u64,
}

/// A backer's promise, held here until it is used or returned.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pledge {
    pub amount: i128,
    /// Share of future income, in hundredths of a percent.
    pub share_bps: u32,
    /// Most the backer can ever receive.
    pub cap: i128,
}

/// The pledge an answerer agrees to when buying.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Terms {
    pub backer: Address,
    pub amount: i128,
    pub share_bps: u32,
    pub cap: i128,
}

/// A used pledge: the backer's claim on future income.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Lien {
    pub backer: Address,
    pub share_bps: u32,
    pub cap: i128,
    /// Income set aside for the backer so far, claimed or not.
    pub paid: i128,
}

/// A payment one owner has proposed and the other has not yet approved.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Payment {
    pub proposer: Address,
    pub to: Address,
    pub amount: i128,
}

/// Everything about the account in one read.
///
/// Flat, because soroban-sdk 30.1 cannot test a struct that holds an optional
/// struct. Offer fields are empty or zero before an offer, lien fields unless a
/// backer's money was used.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Info {
    pub founder: Address,
    pub partner: Address,
    pub token: Address,
    /// Seconds the answerer has to respond to an offer.
    pub answer_window: u64,
    pub state: State,

    pub cash: i128,
    pub locked: i128,
    pub pledged: i128,
    pub owed: i128,
    /// Income that has arrived but is not in a bucket until the next `sync`.
    pub unbooked: i128,

    /// Payments ever proposed. Ids run from 0 to this number minus one.
    pub payment_count: u32,

    /// Who made the offer. It stays set after settling, as a record.
    pub offerer: Option<Address>,
    pub price: i128,
    /// Last second at which the answerer can still sell or buy.
    pub deadline: u64,

    /// Set once the account is settled.
    pub owner: Option<Address>,

    /// Who has a claim on future income.
    pub backer: Option<Address>,
    pub share_bps: u32,
    pub cap: i128,
    /// Income set aside for the backer so far, claimed or not.
    pub paid: i128,
}
