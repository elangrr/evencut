//! What the contract's events should say, spelled out here by hand so that a
//! wrong value in the contract cannot also be wrong in the test.

use std::{collections::BTreeMap, string::String, vec, vec::Vec};

use soroban_sdk::{testutils::Events as _, xdr::ScVal, Address};

use super::world::{Ana, Ben, Deal, Who, World};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Event {
    Opened {
        window: u64,
    },
    Joined,
    Reclaimed {
        amount: i128,
    },
    PaymentProposed {
        id: u32,
        by: Who,
        to: Who,
        amount: i128,
    },
    PaymentApproved {
        id: u32,
        by: Who,
        to: Who,
        amount: i128,
    },
    PaymentCancelled {
        id: u32,
        by: Who,
    },
    Offered {
        offerer: Who,
        price: i128,
        deadline: u64,
    },
    Pledged(Deal),
    Unpledged {
        backer: Who,
        amount: i128,
    },
    Settled {
        owner: Who,
        leaver: Who,
        price: i128,
        backer: Option<Who>,
        timed_out: bool,
    },
    Claimed {
        who: Who,
        amount: i128,
    },
    Withdrawn {
        to: Who,
        amount: i128,
    },
    IncomeBooked {
        amount: i128,
        to_backer: i128,
    },
}

/// Topics, starting with the event's name, and the named values.
type Published = (Vec<ScVal>, BTreeMap<String, ScVal>);

impl World {
    /// Checks everything our contract published in the last call, value by value.
    #[track_caller]
    pub fn published(&self, expected: &[Event]) {
        self.published_by(&self.contract, expected, "");
    }

    #[track_caller]
    pub fn published_by(&self, contract: &Address, expected: &[Event], at: &str) {
        let events = self.env.events().all().filter_by_contract(contract);
        let actual: Vec<Published> = events.events().iter().map(read).collect();
        let wanted: Vec<Published> = expected.iter().map(|event| self.spell(*event)).collect();
        assert_eq!(actual, wanted, "events: {expected:?} {at}");
    }

    fn spell(&self, event: Event) -> Published {
        let who = |who: Who| ScVal::Address((&self.address(who)).into());
        let token = ScVal::Address((&self.asset.address()).into());
        let (name, topics, values): (_, Vec<ScVal>, Vec<(&str, ScVal)>) = match event {
            Event::Opened { window } => (
                "opened",
                vec![who(Ana), who(Ben)],
                vec![("token", token), ("answer_window", window.into())],
            ),
            Event::Joined => ("joined", vec![who(Ben)], vec![]),
            Event::Reclaimed { amount } => {
                ("reclaimed", vec![who(Ana)], vec![("amount", amount.into())])
            }
            Event::PaymentProposed { id, by, to, amount } => (
                "payment_proposed",
                vec![id.into()],
                vec![("by", who(by)), ("to", who(to)), ("amount", amount.into())],
            ),
            Event::PaymentApproved { id, by, to, amount } => (
                "payment_approved",
                vec![id.into()],
                vec![("by", who(by)), ("to", who(to)), ("amount", amount.into())],
            ),
            Event::PaymentCancelled { id, by } => {
                ("payment_cancelled", vec![id.into()], vec![("by", who(by))])
            }
            Event::Offered {
                offerer,
                price,
                deadline,
            } => (
                "offered",
                vec![who(offerer)],
                vec![("price", price.into()), ("deadline", deadline.into())],
            ),
            Event::Pledged(deal) => (
                "pledged",
                vec![who(deal.backer)],
                vec![
                    ("amount", deal.amount.into()),
                    ("share_bps", deal.share_bps.into()),
                    ("cap", deal.cap.into()),
                ],
            ),
            Event::Unpledged { backer, amount } => (
                "unpledged",
                vec![who(backer)],
                vec![("amount", amount.into())],
            ),
            Event::Settled {
                owner,
                leaver,
                price,
                backer,
                timed_out,
            } => {
                let mut values = vec![("price", price.into()), ("timed_out", timed_out.into())];
                // The SDK leaves an empty value out instead of writing it.
                values.extend(backer.map(|backer| ("backer", who(backer))));
                ("settled", vec![who(owner), who(leaver)], values)
            }
            Event::Claimed {
                who: claimer,
                amount,
            } => (
                "claimed",
                vec![who(claimer)],
                vec![("amount", amount.into())],
            ),
            Event::Withdrawn { to, amount } => {
                ("withdrawn", vec![who(to)], vec![("amount", amount.into())])
            }
            Event::IncomeBooked { amount, to_backer } => (
                "income_booked",
                vec![],
                vec![("amount", amount.into()), ("to_backer", to_backer.into())],
            ),
        };
        let mut all_topics = vec![ScVal::Symbol(name.try_into().unwrap())];
        all_topics.extend(topics);
        let values = values.into_iter().map(|(name, value)| (name.into(), value));
        (all_topics, values.collect())
    }
}

fn read(event: &soroban_sdk::xdr::ContractEvent) -> Published {
    let soroban_sdk::xdr::ContractEventBody::V0(body) = &event.body;
    let ScVal::Map(Some(map)) = &body.data else {
        panic!("unexpected event data {:?}", body.data);
    };
    let values = map.iter().map(|entry| match &entry.key {
        ScVal::Symbol(name) => (name.to_utf8_string_lossy(), entry.val.clone()),
        other => panic!("unexpected key {other:?}"),
    });
    (body.topics.to_vec(), values.collect())
}
