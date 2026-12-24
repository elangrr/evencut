//! Every function: what it does, in every state, by every caller, and on both
//! sides of the deadline.

use std::{string::String, vec, vec::Vec as StdVec};

use soroban_sdk::{
    testutils::{
        storage::{Instance as _, Persistent as _},
        Events as _,
    },
    xdr, IntoVal,
};

use super::world::*;
use crate::{Error, EvenCut, Payment, Pledge, State};

const DEAL: Deal = Deal {
    backer: Citra,
    amount: 600,
    share_bps: 2_000,
    cap: 900,
};

const STATES: [State; 4] = [
    State::Pending,
    State::Active,
    State::Offered,
    State::Settled,
];

/// An account in `state` with money, a payment proposal and a pledge where the state allows them.
fn world_in(state: State) -> World {
    let w = World::new();
    w.pay_in(100);
    if state == State::Pending {
        return w;
    }
    w.ok(Ben, Action::Join);
    w.ok(
        Ana,
        Action::Propose {
            by: Ana,
            to: Shop,
            amount: 10,
        },
    );
    if state == State::Active {
        return w;
    }
    w.ok(
        Ana,
        Action::Offer {
            by: Ana,
            price: 1_000,
        },
    );
    w.ok(Citra, Action::Pledge(DEAL));
    if state == State::Offered {
        return w;
    }
    w.ok(Ben, Action::Sell);
    w.pay_in(100);
    w
}

/// Every state-limited action with its state, the one right signer, and valid details.
fn guarded_actions() -> StdVec<(State, Who, Action)> {
    vec![
        (State::Pending, Ben, Action::Join),
        (State::Pending, Ana, Action::Reclaim),
        (
            State::Active,
            Ana,
            Action::Propose {
                by: Ana,
                to: Shop,
                amount: 10,
            },
        ),
        (State::Active, Ben, Action::Approve { by: Ben, id: 0 }),
        (State::Active, Ben, Action::CancelPayment { by: Ben, id: 0 }),
        (State::Active, Ben, Action::Offer { by: Ben, price: 5 }),
        (
            State::Offered,
            Dewi,
            Action::Pledge(Deal {
                backer: Dewi,
                ..DEAL
            }),
        ),
        (State::Offered, Ben, Action::Sell),
        (State::Offered, Ben, Action::Buy(None)),
        (State::Offered, Ben, Action::Buy(Some(DEAL))),
        (State::Settled, Citra, Action::Unpledge { backer: Citra }),
        (State::Settled, Ana, Action::Withdraw { to: Ana, amount: 1 }),
    ]
}

#[test]
fn every_function_is_refused_in_every_wrong_state() {
    for (right_state, signer, action) in guarded_actions() {
        for state in STATES {
            let w = world_in(state);
            if state == right_state {
                w.ok(signer, action);
            } else {
                let before = w.info();
                w.refuses(signer, action, Error::WrongState);
                assert_eq!(w.info(), before);
            }
        }
    }
    for state in STATES {
        let w = world_in(state);
        w.set_time(START + WINDOW + 1);
        if state == State::Offered {
            w.ok(Eve, Action::Expire);
        } else {
            w.refuses(Eve, Action::Expire, Error::WrongState);
        }
    }
}

#[test]
fn every_function_is_refused_for_every_wrong_signer() {
    for (state, right_signer, action) in guarded_actions() {
        let w = world_in(state);
        let before = (w.info(), w.everyones_money());
        for signer in EVERYONE {
            if signer != right_signer {
                assert_eq!(w.act(signer, action), UNSIGNED, "{signer:?} {action:?}");
            }
        }
        assert_eq!(w.act_unsigned(action), UNSIGNED, "{action:?}");
        assert_eq!((w.info(), w.everyones_money()), before);
        w.ok(right_signer, action);
    }
}

#[test]
fn people_who_are_not_owners_are_refused_in_their_own_name() {
    for who in [Citra, Dewi, Eve, Shop] {
        let w = world_in(State::Active);
        for action in [
            Action::Propose {
                by: who,
                to: who,
                amount: 1,
            },
            Action::Approve { by: who, id: 0 },
            Action::CancelPayment { by: who, id: 0 },
            Action::Offer { by: who, price: 1 },
        ] {
            w.refuses(who, action, Error::NotOwner);
        }
    }
}

#[test]
fn a_signature_covers_the_exact_details() {
    let w = world_in(State::Active);
    let cheap = Action::Offer { by: Ana, price: 1 };
    let dear = Action::Offer {
        by: Ana,
        price: 999,
    };
    assert_eq!(w.act_with_signature_for(Ana, cheap, dear), UNSIGNED);

    let w = world_in(State::Offered);
    let signed = Action::Pledge(Deal {
        backer: Dewi,
        ..DEAL
    });
    let changed = Action::Pledge(Deal {
        backer: Dewi,
        cap: 1,
        ..DEAL
    });
    assert_eq!(w.act_with_signature_for(Dewi, signed, changed), UNSIGNED);
    assert_eq!(
        w.act_with_signature_for(Ben, Action::Buy(None), Action::Buy(Some(DEAL))),
        UNSIGNED
    );

    let w = world_in(State::Settled);
    let small = Action::Withdraw { to: Ana, amount: 1 };
    for changed in [
        Action::Withdraw { to: Eve, amount: 1 },
        Action::Withdraw { to: Ana, amount: 2 },
    ] {
        assert_eq!(w.act_with_signature_for(Ana, small, changed), UNSIGNED);
    }
}

#[test]
fn anyone_can_expire_claim_and_sync_without_signing() {
    let w = world_in(State::Offered);
    w.pass_deadline();
    assert_eq!(w.act_unsigned(Action::Sync), Ok(()));
    assert_eq!(w.act_unsigned(Action::Expire), Ok(()));
    assert_eq!(w.act_unsigned(Action::Claim { who: Ben }), Ok(()));
    assert_eq!(w.purse(Ben), PURSE + 50 + 1_000);
}

#[test]
fn the_deadline_is_the_last_second_to_answer() {
    let answers = [
        (Ben, Action::Sell),
        (Ben, Action::Buy(None)),
        (Ben, Action::Buy(Some(DEAL))),
        (
            Dewi,
            Action::Pledge(Deal {
                backer: Dewi,
                ..DEAL
            }),
        ),
    ];
    for (signer, action) in answers {
        let w = world_in(State::Offered);
        assert_eq!(w.info().deadline, START + WINDOW);
        w.set_time(START + WINDOW);
        w.refuses(Eve, Action::Expire, Error::OfferStillOpen);
        w.ok(signer, action);

        let w = world_in(State::Offered);
        w.set_time(START + WINDOW + 1);
        w.refuses(signer, action, Error::OfferExpired);
        w.ok(Eve, Action::Expire);
    }
}

#[test]
fn opening_checks_the_people_and_the_window() {
    const DAY: u64 = 86_400;
    let w = World::new();
    let open = |founder: &_, partner: &_, window| {
        w.env.as_contract(&w.contract, || {
            EvenCut::__constructor(
                w.env.clone(),
                Clone::clone(founder),
                Clone::clone(partner),
                w.asset.address(),
                window,
            )
        })
    };
    let (ana, ben) = (w.address(Ana), w.address(Ben));
    assert_eq!(open(&ana, &ana, 60), Err(Error::InvalidOwner));
    assert_eq!(open(&w.contract, &ben, 60), Err(Error::InvalidOwner));
    assert_eq!(open(&ana, &w.contract, 60), Err(Error::InvalidOwner));
    for window in [0, 59, 90 * DAY + 1, u64::MAX] {
        assert_eq!(open(&ana, &ben, window), Err(Error::InvalidWindow));
    }
    for window in [60, 90 * DAY] {
        w.env
            .register(EvenCut, (&ana, &ben, w.asset.address(), window));
        let signers: StdVec<_> = w.env.auths().into_iter().map(|(who, _)| who).collect();
        assert_eq!(signers, vec![ana.clone()], "only the founder signs");
    }
}

#[test]
fn info_reports_the_opening_details() {
    let w = World::new();
    w.pay_in(7);
    let info = w.info();
    assert_eq!(
        (info.founder, info.partner, info.token),
        (w.address(Ana), w.address(Ben), w.asset.address())
    );
    assert_eq!(
        (info.answer_window, info.state, info.cash, info.unbooked),
        (WINDOW, State::Pending, 0, 7)
    );
    assert_eq!((info.offerer, info.owner, info.backer), (None, None, None));
}

#[test]
fn payments_are_proposed_approved_and_cancelled() {
    let w = World::active(100);
    let pay = Action::Propose {
        by: Ben,
        to: Shop,
        amount: 60,
    };
    for id in 0..3 {
        w.ok(Ben, pay);
        let stored = w.client().payment(&id).unwrap();
        assert_eq!(
            stored,
            Payment {
                proposer: w.address(Ben),
                to: w.address(Shop),
                amount: 60
            }
        );
    }
    assert_eq!(w.info().payment_count, 3);
    let shop = w.purse(Shop);
    w.ok(Ana, Action::Approve { by: Ana, id: 1 });
    assert_eq!(w.purse(Shop), shop + 60);
    assert_eq!(w.client().payment(&1), None);

    // Each proposal works once, and only while there is enough money.
    w.refuses(
        Ana,
        Action::Approve { by: Ana, id: 1 },
        Error::PaymentNotFound,
    );
    w.refuses(
        Ana,
        Action::Approve { by: Ana, id: 0 },
        Error::InsufficientCash,
    );
    w.ok(Ben, Action::CancelPayment { by: Ben, id: 0 });
    w.ok(Ana, Action::CancelPayment { by: Ana, id: 2 });
    w.refuses(
        Ana,
        Action::CancelPayment { by: Ana, id: 2 },
        Error::PaymentNotFound,
    );
    assert_eq!(w.info().cash, 40);
}

#[test]
fn amounts_and_terms_are_checked() {
    let w = World::active(100);
    for amount in [0, -1, i128::MIN] {
        let propose = Action::Propose {
            by: Ana,
            to: Shop,
            amount,
        };
        w.refuses(Ana, propose, Error::InvalidAmount);
        w.refuses(
            Ana,
            Action::Offer {
                by: Ana,
                price: amount,
            },
            Error::InvalidAmount,
        );
    }
    for price in [i128::MAX / 2 + 1, i128::MAX] {
        w.refuses(Ana, Action::Offer { by: Ana, price }, Error::InvalidAmount);
    }
    // More than she has.
    w.refuses(
        Ana,
        Action::Offer {
            by: Ana,
            price: PURSE + 1,
        },
        Error::TokenFailed,
    );

    let w = World::offered(0, 1_000);
    let bad = [
        (Deal { amount: 0, ..DEAL }, Error::InvalidAmount),
        (Deal { amount: -1, ..DEAL }, Error::InvalidAmount),
        (
            Deal {
                amount: 1_001,
                ..DEAL
            },
            Error::InvalidAmount,
        ),
        (
            Deal {
                share_bps: 0,
                ..DEAL
            },
            Error::InvalidTerms,
        ),
        (
            Deal {
                share_bps: 10_001,
                ..DEAL
            },
            Error::InvalidTerms,
        ),
        (Deal { cap: 0, ..DEAL }, Error::InvalidTerms),
        (Deal { cap: -1, ..DEAL }, Error::InvalidTerms),
        (
            Deal {
                backer: Ana,
                ..DEAL
            },
            Error::OwnerCannotPledge,
        ),
        (
            Deal {
                backer: Ben,
                ..DEAL
            },
            Error::OwnerCannotPledge,
        ),
    ];
    for (deal, error) in bad {
        w.refuses(deal.backer, Action::Pledge(deal), error);
    }
    let widest = Deal {
        amount: 1_000,
        share_bps: 10_000,
        cap: i128::MAX,
        ..DEAL
    };
    w.ok(Citra, Action::Pledge(widest));
    w.ok(
        Dewi,
        Action::Pledge(Deal {
            backer: Dewi,
            amount: 1,
            share_bps: 1,
            cap: 1,
        }),
    );

    let w = world_in(State::Settled);
    for amount in [0, -1] {
        w.refuses(
            Ana,
            Action::Withdraw { to: Ana, amount },
            Error::InvalidAmount,
        );
    }
    let too_much = Action::Withdraw {
        to: Ana,
        amount: 101,
    };
    w.refuses(Ana, too_much, Error::InsufficientCash);
}

#[test]
fn money_cannot_be_sent_from_the_account_to_itself() {
    let w = world_in(State::Active);
    let args = (w.address(Ana), &w.contract, 1_i128).into_val(&w.env);
    assert_eq!(
        w.call(Ana, "propose", args),
        refused(Error::InvalidRecipient)
    );
    let w = world_in(State::Settled);
    let args = (&w.contract, 1_i128).into_val(&w.env);
    assert_eq!(
        w.call(Ana, "withdraw", args),
        refused(Error::InvalidRecipient)
    );
}

#[test]
fn pledges_can_be_read_until_used() {
    let w = World::offered(0, 1_000);
    w.ok(Citra, Action::Pledge(DEAL));
    assert_eq!(
        w.client().pledge_of(&w.address(Citra)),
        Some(Pledge {
            amount: 600,
            share_bps: 2_000,
            cap: 900
        })
    );
    w.refuses(Citra, Action::Pledge(DEAL), Error::PledgeExists);
    w.ok(Ben, Action::Buy(Some(DEAL)));
    assert_eq!(w.client().pledge_of(&w.address(Citra)), None);
    let info = w.info();
    assert_eq!(
        (info.backer, info.share_bps, info.cap, info.paid),
        (Some(w.address(Citra)), 2_000, 900, 0)
    );
    w.refuses(
        Citra,
        Action::Unpledge { backer: Citra },
        Error::PledgeNotFound,
    );
}

#[test]
fn claiming_nothing_is_refused() {
    let w = world_in(State::Settled);
    w.refuses(Eve, Action::Claim { who: Eve }, Error::NothingOwed);
    let w = World::new();
    w.refuses(Ana, Action::Reclaim, Error::NothingOwed);
}

/// The names of the events our contract published in the last call.
fn event_names(w: &World) -> StdVec<String> {
    let events = w.env.events().all().filter_by_contract(&w.contract);
    events
        .events()
        .iter()
        .map(|event| {
            let xdr::ContractEventBody::V0(body) = &event.body;
            match &body.topics[0] {
                xdr::ScVal::Symbol(name) => name.to_utf8_string_lossy(),
                other => panic!("unexpected topic {other:?}"),
            }
        })
        .collect()
}

#[test]
fn every_state_change_publishes_its_event() {
    let names = [
        "joined",
        "reclaimed",
        "payment_proposed",
        "payment_approved",
        "payment_cancelled",
        "offered",
        "pledged",
        "settled",
        "settled",
        "settled",
        "unpledged",
        "withdrawn",
    ];
    for ((state, signer, action), name) in guarded_actions().into_iter().zip(names) {
        let w = world_in(state);
        w.ok(Eve, Action::Sync);
        w.ok(signer, action);
        assert_eq!(event_names(&w), [name], "{action:?}");
    }
    let w = world_in(State::Offered);
    w.pay_in(5);
    w.ok(Eve, Action::Sync);
    assert_eq!(event_names(&w), ["income_booked"]);
    w.pass_deadline();
    w.ok(Eve, Action::Expire);
    assert_eq!(event_names(&w), ["settled"]);
    w.ok(Eve, Action::Claim { who: Ben });
    assert_eq!(event_names(&w), ["claimed"]);

    w.env.register(
        EvenCut,
        (w.address(Ana), w.address(Ben), w.asset.address(), WINDOW),
    );
    let opened = w.env.events().all();
    assert_eq!(opened.events().len(), 1);
}

#[test]
fn every_change_extends_storage_to_the_longest_lifetime() {
    for (state, signer, action) in guarded_actions() {
        let w = world_in(state);
        // Some time passes, so an entry that is not extended would show it.
        let longest = w.env.as_contract(&w.contract, || w.env.storage().max_ttl());
        w.advance_ledgers(1_000);
        w.ok(signer, action);
        w.env.as_contract(&w.contract, || {
            assert_eq!(w.env.storage().instance().get_ttl(), longest, "{action:?}");
        });
    }
    let w = world_in(State::Offered);
    let longest = w.env.as_contract(&w.contract, || w.env.storage().max_ttl());
    w.env.as_contract(&w.contract, || {
        let storage = w.env.storage().persistent();
        let entries = storage.all();
        assert_eq!(entries.len(), 4, "one payment, one pledge and two debts");
        for key in entries.keys() {
            assert_eq!(storage.get_ttl(&key), longest);
        }
    });
}
