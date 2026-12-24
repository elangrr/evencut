//! The money rules: which bucket each unit is in, and how it moves.

use soroban_sdk::{token::TokenClient, Address, Env};

use crate::{
    error::Error,
    events::{IncomeBooked, Settled},
    storage::{self, Books, Config},
    types::{Info, Lien, Offer, State},
};

const BPS_IN_WHOLE: i128 = 10_000;

/// The account as loaded for one call. Changes to `books` are stored by `save`.
pub struct Account<'a> {
    env: &'a Env,
    pub config: Config,
    pub books: Books,
}

impl<'a> Account<'a> {
    pub fn load(env: &'a Env) -> Result<Self, Error> {
        let (config, books) = storage::load(env)?;
        Ok(Self { env, config, books })
    }

    pub fn save(self) {
        storage::save_books(self.env, &self.books);
    }

    pub fn require_state(&self, state: State) -> Result<(), Error> {
        ensure(self.books.state == state, Error::WrongState)
    }

    /// Checks that `who` is one of the two owners and returns the other one.
    pub fn other_owner(&self, who: &Address) -> Result<Address, Error> {
        if *who == self.config.founder {
            Ok(self.config.partner.clone())
        } else if *who == self.config.partner {
            Ok(self.config.founder.clone())
        } else {
            Err(Error::NotOwner)
        }
    }

    pub fn open_offer(&self) -> Result<Offer, Error> {
        self.require_state(State::Offered)?;
        storage::offer(self.env).ok_or(Error::WrongState)
    }

    /// The open offer, if the answerer can still respond to it.
    pub fn answerable_offer(&self) -> Result<Offer, Error> {
        let offer = self.open_offer()?;
        ensure(!self.is_past(&offer), Error::OfferExpired)?;
        Ok(offer)
    }

    pub fn is_past(&self, offer: &Offer) -> bool {
        self.env.ledger().timestamp() > offer.deadline
    }

    /// Money that arrived by plain transfer and is not in a bucket yet.
    pub fn unbooked(&self) -> Result<i128, Error> {
        let balance = TokenClient::new(self.env, &self.config.token)
            .try_balance(&self.env.current_contract_address())
            .map_err(|_| Error::TokenFailed)?
            .map_err(|_| Error::TokenFailed)?;
        let books = &self.books;
        let booked = add(add(books.cash, books.locked)?, books.pledged)?;
        // Negative only if the token's issuer took money back.
        Ok(sub(balance, add(booked, books.owed)?)?.max(0))
    }

    /// Books new income, setting the backer's share aside first.
    pub fn sync(&mut self) -> Result<(), Error> {
        let income = self.unbooked()?;
        if income == 0 {
            return Ok(());
        }
        let mut to_backer = 0;
        if let Some(mut lien) = storage::lien(self.env) {
            let left = sub(lien.cap, lien.paid)?;
            to_backer = share_rounded_up(income, lien.share_bps)?.min(left);
            lien.paid = add(lien.paid, to_backer)?;
            self.credit(&lien.backer, to_backer)?;
            storage::set_lien(self.env, &lien);
        }
        self.books.cash = add(self.books.cash, sub(income, to_backer)?)?;
        IncomeBooked {
            amount: income,
            to_backer,
        }
        .publish(self.env);
        Ok(())
    }

    /// Sets money aside for `who` to claim later.
    pub fn credit(&mut self, who: &Address, amount: i128) -> Result<(), Error> {
        if amount > 0 {
            self.books.owed = add(self.books.owed, amount)?;
            storage::set_owed(self.env, who, add(storage::owed(self.env, who), amount)?);
        }
        Ok(())
    }

    /// Removes and returns everything set aside for `who`.
    pub fn take_owed(&mut self, who: &Address) -> Result<i128, Error> {
        let amount = storage::owed(self.env, who);
        ensure(amount > 0, Error::NothingOwed)?;
        self.books.owed = sub(self.books.owed, amount)?;
        storage::clear_owed(self.env, who);
        Ok(amount)
    }

    pub fn take_cash(&mut self, amount: i128) -> Result<(), Error> {
        ensure(amount <= self.books.cash, Error::InsufficientCash)?;
        self.books.cash = sub(self.books.cash, amount)?;
        Ok(())
    }

    /// Sets half of the joint money aside for each owner. An odd unit goes to the answerer.
    pub fn split_cash(&mut self, offerer: &Address, answerer: &Address) -> Result<(), Error> {
        let cash = self.books.cash;
        let half = cash / 2;
        self.books.cash = 0;
        self.credit(offerer, half)?;
        self.credit(answerer, sub(cash, half)?)
    }

    /// Ends the offer with the answerer selling, by choice or by silence.
    pub fn settle_sale(&mut self, offer: &Offer, timed_out: bool) -> Result<(), Error> {
        self.split_cash(&offer.offerer, &offer.answerer)?;
        self.books.locked = 0;
        self.credit(&offer.answerer, offer.price)?;
        self.finish(Settled {
            owner: offer.offerer.clone(),
            leaver: offer.answerer.clone(),
            price: offer.price,
            backer: None,
            timed_out,
        });
        Ok(())
    }

    /// Ends the offer with the answerer buying. Their money must already be here.
    pub fn settle_purchase(&mut self, offer: &Offer, lien: Option<Lien>) -> Result<(), Error> {
        self.split_cash(&offer.offerer, &offer.answerer)?;
        self.books.locked = 0;
        // The offerer gets the sale price and their own locked money back.
        self.credit(&offer.offerer, add(offer.price, offer.price)?)?;
        let backer = lien.as_ref().map(|lien| lien.backer.clone());
        if let Some(lien) = lien {
            storage::set_lien(self.env, &lien);
        }
        self.finish(Settled {
            owner: offer.answerer.clone(),
            leaver: offer.offerer.clone(),
            price: offer.price,
            backer,
            timed_out: false,
        });
        Ok(())
    }

    // Settling only sets money aside. If it sent any, a seller could block the
    // buyout by making their own account refuse the transfer.
    fn finish(&mut self, ending: Settled) {
        self.books.owner = Some(ending.owner.clone());
        self.books.state = State::Settled;
        ending.publish(self.env);
    }

    /// Brings money in. `from` must have signed for this transfer.
    pub fn pull(&self, from: &Address, amount: i128) -> Result<(), Error> {
        self.transfer(from, &self.env.current_contract_address(), amount)
    }

    pub fn pay(&self, to: &Address, amount: i128) -> Result<(), Error> {
        self.transfer(&self.env.current_contract_address(), to, amount)
    }

    fn transfer(&self, from: &Address, to: &Address, amount: i128) -> Result<(), Error> {
        // A fully backed buyer pays nothing, so they need no working token account.
        if amount == 0 {
            return Ok(());
        }
        TokenClient::new(self.env, &self.config.token)
            .try_transfer(from, to, &amount)
            .map_err(|_| Error::TokenFailed)?
            .map_err(|_| Error::TokenFailed)
    }

    pub fn info(self) -> Result<Info, Error> {
        let unbooked = self.unbooked()?;
        let offer = storage::offer(self.env);
        let lien = storage::lien(self.env);
        let Self { config, books, .. } = self;
        Ok(Info {
            founder: config.founder,
            partner: config.partner,
            token: config.token,
            answer_window: config.answer_window,
            state: books.state,
            cash: books.cash,
            locked: books.locked,
            pledged: books.pledged,
            owed: books.owed,
            unbooked,
            payment_count: books.payment_count,
            price: offer.as_ref().map_or(0, |offer| offer.price),
            deadline: offer.as_ref().map_or(0, |offer| offer.deadline),
            offerer: offer.map(|offer| offer.offerer),
            owner: books.owner,
            share_bps: lien.as_ref().map_or(0, |lien| lien.share_bps),
            cap: lien.as_ref().map_or(0, |lien| lien.cap),
            paid: lien.as_ref().map_or(0, |lien| lien.paid),
            backer: lien.map(|lien| lien.backer),
        })
    }
}

pub fn ensure(condition: bool, error: Error) -> Result<(), Error> {
    if condition {
        Ok(())
    } else {
        Err(error)
    }
}

pub fn add(a: i128, b: i128) -> Result<i128, Error> {
    a.checked_add(b).ok_or(Error::Overflow)
}

pub fn sub(a: i128, b: i128) -> Result<i128, Error> {
    a.checked_sub(b).ok_or(Error::Overflow)
}

/// `ceil(amount * bps / 10000)` without the product overflowing.
///
/// If it could overflow, one huge payment would make every later `sync` fail
/// and freeze the account.
fn share_rounded_up(amount: i128, bps: u32) -> Result<i128, Error> {
    let bps = i128::from(bps);
    let whole = (amount / BPS_IN_WHOLE)
        .checked_mul(bps)
        .ok_or(Error::Overflow)?;
    let rest = (amount % BPS_IN_WHOLE * bps + BPS_IN_WHOLE - 1) / BPS_IN_WHOLE;
    add(whole, rest)
}
