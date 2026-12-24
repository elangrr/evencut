//! A second, much simpler EvenCut, written from `docs/CONTRACT.md` with plain
//! arithmetic. The random-action test compares the contract with it.

use std::vec::Vec;

use super::{
    event::Event,
    world::{Action, Deal, Line, Who, Who::*, PURSE, START},
};
use crate::State;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ModelOffer {
    pub offerer: Who,
    pub answerer: Who,
    pub price: i128,
    pub deadline: u64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ModelPayment {
    pub proposer: Who,
    pub to: Who,
    pub amount: i128,
}

#[derive(Clone, Debug)]
pub struct Model {
    pub now: u64,
    pub window: u64,
    /// What the last call should have published.
    pub events: Vec<Event>,
    pub state: State,
    pub held: i128,
    pub cash: i128,
    pub locked: i128,
    pub owed: [i128; 6],
    pub pledges: [Option<Deal>; 6],
    pub payments: Vec<Option<ModelPayment>>,
    pub offer: Option<ModelOffer>,
    pub owner: Option<Who>,
    pub lien: Option<(Deal, i128)>,
    pub purse: [i128; 6],
    limit: [i128; 6],
    frozen: [bool; 6],
}

impl Model {
    pub fn new(window: u64, without_line: &[Who]) -> Self {
        let mut model = Self {
            now: START,
            window,
            events: Vec::new(),
            state: State::Pending,
            held: 0,
            cash: 0,
            locked: 0,
            owed: [0; 6],
            pledges: [None; 6],
            payments: Vec::new(),
            offer: None,
            owner: None,
            lien: None,
            purse: [PURSE; 6],
            limit: [i64::MAX.into(); 6],
            frozen: [false; 6],
        };
        for who in without_line {
            // No trustline: holds nothing, and can neither send nor receive.
            model.purse[*who as usize] = 0;
            model.frozen[*who as usize] = true;
        }
        model
    }

    pub fn set_line(&mut self, who: Who, line: Line) {
        let who = who as usize;
        self.frozen[who] = line == Line::Frozen;
        self.limit[who] = match line {
            Line::Full => self.purse[who],
            _ => i64::MAX.into(),
        };
    }

    pub fn pledged(&self) -> i128 {
        self.pledges.iter().flatten().map(|deal| deal.amount).sum()
    }

    pub fn unbooked(&self) -> i128 {
        let owed: i128 = self.owed.iter().sum();
        self.held - self.cash - self.locked - self.pledged() - owed
    }

    pub fn can_receive(&self, who: Who, amount: i128) -> bool {
        let who = who as usize;
        !self.frozen[who] && self.purse[who] + amount <= self.limit[who]
    }

    pub fn can_send(&self, who: Who, amount: i128) -> bool {
        amount >= 0 && !self.frozen[who as usize] && self.purse[who as usize] >= amount
    }

    /// Whether the action should succeed. Changes nothing if it should not.
    pub fn apply(&mut self, signer: Option<Who>, action: Action) -> bool {
        self.events.clear();
        let mut next = self.clone();
        let allowed = next.attempt(signer, action).is_some();
        if allowed {
            *self = next;
        }
        allowed
    }

    // `None` means refused.
    fn attempt(&mut self, signer: Option<Who>, action: Action) -> Option<()> {
        if let Action::PayIn { from, amount } = action {
            when(signer == Some(from) && self.can_send(from, amount))?;
            return self.bring_in(from, amount);
        }
        self.book_income();
        match action {
            Action::PayIn { .. } | Action::Sync => {}
            Action::Join => {
                when(self.state == State::Pending && signer == Some(Ben))?;
                self.state = State::Active;
                self.events.push(Event::Joined);
            }
            Action::Reclaim => {
                when(self.state == State::Pending && signer == Some(Ana) && self.cash > 0)?;
                self.events.push(Event::Reclaimed { amount: self.cash });
                self.owed[Ana as usize] += self.cash;
                self.cash = 0;
            }
            Action::Propose { by, to, amount } => {
                self.owner_acts(signer, by)?;
                when(amount > 0)?;
                let id = self.payments.len() as u32;
                self.events
                    .push(Event::PaymentProposed { id, by, to, amount });
                self.payments.push(Some(ModelPayment {
                    proposer: by,
                    to,
                    amount,
                }));
            }
            Action::Approve { by, id } => {
                self.owner_acts(signer, by)?;
                let payment = self.payments.get_mut(id as usize)?.take()?;
                when(payment.proposer != by && payment.amount <= self.cash)?;
                self.cash -= payment.amount;
                self.send_out(payment.to, payment.amount)?;
                let ModelPayment { to, amount, .. } = payment;
                self.events
                    .push(Event::PaymentApproved { id, by, to, amount });
            }
            Action::CancelPayment { by, id } => {
                self.owner_acts(signer, by)?;
                self.payments.get_mut(id as usize)?.take()?;
                self.events.push(Event::PaymentCancelled { id, by });
            }
            Action::Offer { by, price } => {
                self.owner_acts(signer, by)?;
                when(price > 0 && price <= i128::from(i64::MAX / 4) && self.can_send(by, price))?;
                let answerer = if by == Ana { Ben } else { Ana };
                let offer = ModelOffer {
                    offerer: by,
                    answerer,
                    price,
                    deadline: self.now + self.window,
                };
                self.share_cash(offer);
                self.bring_in(by, price)?;
                self.locked = price;
                self.offer = Some(offer);
                self.state = State::Offered;
                self.events.push(Event::Offered {
                    offerer: by,
                    price,
                    deadline: offer.deadline,
                });
            }
            Action::Pledge(deal) => {
                let offer = self.answerable()?;
                let backer = deal.backer;
                when(signer == Some(backer) && backer != Ana && backer != Ben)?;
                when(self.pledges[backer as usize].is_none())?;
                when(deal.amount > 0 && deal.amount <= offer.price)?;
                when(deal.share_bps >= 1 && deal.share_bps <= 10_000 && deal.cap > 0)?;
                when(self.can_send(backer, deal.amount))?;
                self.bring_in(backer, deal.amount)?;
                self.pledges[backer as usize] = Some(deal);
                self.events.push(Event::Pledged(deal));
            }
            Action::Unpledge { backer } => {
                when(self.state == State::Settled && signer == Some(backer))?;
                let deal = self.pledges[backer as usize].take()?;
                self.send_out(backer, deal.amount)?;
                let amount = deal.amount;
                self.events.push(Event::Unpledged { backer, amount });
            }
            Action::Sell { price } => {
                let offer = self.answerable()?;
                when(signer == Some(offer.answerer) && price == offer.price)?;
                self.settle_sale(offer, false);
            }
            Action::Expire => {
                when(self.state == State::Offered)?;
                let offer = self.offer?;
                when(self.now > offer.deadline)?;
                self.settle_sale(offer, true);
            }
            Action::Buy { price, terms } => {
                let offer = self.answerable()?;
                when(signer == Some(offer.answerer) && price == offer.price)?;
                let mut cost = offer.price;
                if let Some(deal) = terms {
                    let stored = self.pledges[deal.backer as usize].take()?;
                    when(stored == deal)?;
                    cost -= deal.amount;
                    self.lien = Some((deal, 0));
                }
                if cost > 0 {
                    when(self.can_send(offer.answerer, cost))?;
                    self.bring_in(offer.answerer, cost)?;
                }
                self.share_cash(offer);
                self.owed[offer.offerer as usize] += 2 * offer.price;
                let backer = terms.map(|deal| deal.backer);
                self.close(offer.answerer, offer.offerer, price, backer, false);
            }
            Action::Claim { who } => {
                let amount = self.owed[who as usize];
                when(amount > 0)?;
                self.owed[who as usize] = 0;
                self.send_out(who, amount)?;
                self.events.push(Event::Claimed { who, amount });
            }
            Action::Withdraw { to, amount } => {
                when(self.state == State::Settled && signer == self.owner)?;
                when(amount > 0 && amount <= self.cash)?;
                self.cash -= amount;
                self.send_out(to, amount)?;
                self.events.push(Event::Withdrawn { to, amount });
            }
        }
        Some(())
    }

    fn book_income(&mut self) {
        let income = self.unbooked();
        if income == 0 {
            return;
        }
        let mut rest = income;
        if let Some((deal, paid)) = &mut self.lien {
            let share = (income * i128::from(deal.share_bps) + 9_999) / 10_000;
            let share = share.min(deal.cap - *paid);
            *paid += share;
            self.owed[deal.backer as usize] += share;
            rest -= share;
        }
        self.cash += rest;
        self.events.push(Event::IncomeBooked {
            amount: income,
            to_backer: income - rest,
        });
    }

    fn owner_acts(&self, signer: Option<Who>, by: Who) -> Option<()> {
        when(self.state == State::Active && signer == Some(by) && (by == Ana || by == Ben))
    }

    fn answerable(&self) -> Option<ModelOffer> {
        let offer = self.offer?;
        when(self.state == State::Offered && self.now <= offer.deadline)?;
        Some(offer)
    }

    fn share_cash(&mut self, offer: ModelOffer) {
        self.owed[offer.offerer as usize] += self.cash / 2;
        self.owed[offer.answerer as usize] += self.cash - self.cash / 2;
        self.cash = 0;
    }

    fn settle_sale(&mut self, offer: ModelOffer, timed_out: bool) {
        self.share_cash(offer);
        self.owed[offer.answerer as usize] += offer.price;
        self.close(offer.offerer, offer.answerer, offer.price, None, timed_out);
    }

    fn close(
        &mut self,
        owner: Who,
        leaver: Who,
        price: i128,
        backer: Option<Who>,
        timed_out: bool,
    ) {
        self.locked = 0;
        self.owner = Some(owner);
        self.state = State::Settled;
        self.events.push(Event::Settled {
            owner,
            leaver,
            price,
            backer,
            timed_out,
        });
    }

    fn bring_in(&mut self, from: Who, amount: i128) -> Option<()> {
        self.purse[from as usize] -= amount;
        self.held += amount;
        Some(())
    }

    fn send_out(&mut self, to: Who, amount: i128) -> Option<()> {
        when(self.can_receive(to, amount))?;
        self.purse[to as usize] += amount;
        self.held -= amount;
        Some(())
    }
}

fn when(condition: bool) -> Option<()> {
    condition.then_some(())
}
