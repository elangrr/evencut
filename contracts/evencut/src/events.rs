//! One event per state change, so the full history can be read off-chain.

use soroban_sdk::{contractevent, Address};

#[contractevent]
pub struct Opened {
    #[topic]
    pub founder: Address,
    #[topic]
    pub partner: Address,
    pub token: Address,
    pub answer_window: u64,
}

#[contractevent]
pub struct Joined {
    #[topic]
    pub partner: Address,
}

#[contractevent]
pub struct Reclaimed {
    #[topic]
    pub founder: Address,
    pub amount: i128,
}

#[contractevent]
pub struct PaymentProposed {
    #[topic]
    pub id: u32,
    pub by: Address,
    pub to: Address,
    pub amount: i128,
}

#[contractevent]
pub struct PaymentApproved {
    #[topic]
    pub id: u32,
    pub by: Address,
    pub to: Address,
    pub amount: i128,
}

#[contractevent]
pub struct PaymentCancelled {
    #[topic]
    pub id: u32,
    pub by: Address,
}

#[contractevent]
pub struct Offered {
    #[topic]
    pub offerer: Address,
    pub price: i128,
    pub deadline: u64,
}

#[contractevent]
pub struct Pledged {
    #[topic]
    pub backer: Address,
    pub amount: i128,
    pub share_bps: u32,
    pub cap: i128,
}

#[contractevent]
pub struct Unpledged {
    #[topic]
    pub backer: Address,
    pub amount: i128,
}

#[contractevent]
pub struct Settled {
    #[topic]
    pub owner: Address,
    #[topic]
    pub leaver: Address,
    pub price: i128,
    pub backer: Option<Address>,
    /// True when the answerer stayed silent.
    pub timed_out: bool,
}

#[contractevent]
pub struct Claimed {
    #[topic]
    pub who: Address,
    pub amount: i128,
}

#[contractevent]
pub struct Withdrawn {
    #[topic]
    pub to: Address,
    pub amount: i128,
}

#[contractevent]
pub struct IncomeBooked {
    pub amount: i128,
    /// The part set aside for the backer.
    pub to_backer: i128,
}
