use soroban_sdk::contracterror;

/// Every way a call can be refused by the contract itself.
///
/// A missing signature is refused earlier, by the network, and has no code here.
#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// Founder and partner must be two different people, and not this contract.
    InvalidOwner = 1,
    /// The answer window must be 1 hour to 90 days.
    InvalidWindow = 2,
    /// This action is not possible in the account's current state.
    WrongState = 3,
    /// Only the founder or the partner can do this.
    NotOwner = 4,
    /// The amount or price is zero, negative or too large.
    InvalidAmount = 5,
    /// Money cannot be sent from this contract to itself.
    InvalidRecipient = 6,
    /// No open payment proposal has this id.
    PaymentNotFound = 7,
    /// The proposer cannot approve their own payment.
    OwnProposal = 8,
    /// The account does not hold enough joint money.
    InsufficientCash = 9,
    /// The answer window has closed.
    OfferExpired = 10,
    /// The answer window is still open.
    OfferStillOpen = 11,
    /// An owner cannot also be a backer.
    OwnerCannotPledge = 12,
    /// The share must be 1 to 10000 basis points and the cap above zero.
    InvalidTerms = 13,
    /// This backer already has an open pledge.
    PledgeExists = 14,
    /// This backer has no open pledge.
    PledgeNotFound = 15,
    /// The price is not the offer's, or the terms are not the backer's.
    TermsMismatch = 16,
    /// There is nothing to claim.
    NothingOwed = 17,
    /// The token refused the transfer or could not be read.
    TokenFailed = 18,
    /// A sum does not fit in the number type.
    Overflow = 19,
}
