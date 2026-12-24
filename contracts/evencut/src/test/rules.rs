//! The seven rules of `docs/CONTRACT.md`. Each has a test that it holds and a
//! test that tries to break it. The random-action test checks them all again.

use super::{event::Event, world::*};
use crate::{Error, Info, State};

fn deal(amount: i128, share_bps: u32, cap: i128) -> Deal {
    Deal {
        backer: Citra,
        amount,
        share_bps,
        cap,
    }
}

fn buckets(info: &Info) -> i128 {
    info.cash + info.locked + info.pledged + info.owed
}

/// Rule 1, checked at one moment.
#[track_caller]
fn assert_conserved(w: &World) {
    let info = w.info();
    assert_eq!(buckets(&info) + info.unbooked, w.held());
    let everyone: i128 = EVERYONE.iter().map(|who| w.purse(*who)).sum();
    assert_eq!(everyone + w.held(), 6 * PURSE);
}

// Rule 1: conservation

#[test]
fn rule_1_holds_through_a_whole_life() {
    let w = World::new();
    let deal = deal(750, 2_000, 900);
    let steps = [
        (
            Shop,
            Action::PayIn {
                from: Shop,
                amount: 301,
            },
        ),
        (Ana, Action::Reclaim),
        (Ben, Action::Join),
        (Eve, Action::Claim { who: Ana }),
        (
            Shop,
            Action::PayIn {
                from: Shop,
                amount: 1_001,
            },
        ),
        (
            Ana,
            Action::Propose {
                by: Ana,
                to: Shop,
                amount: 100,
            },
        ),
        (Ben, Action::Approve { by: Ben, id: 0 }),
        (
            Ana,
            Action::Offer {
                by: Ana,
                price: 1_000,
            },
        ),
        (Citra, Action::Pledge(deal)),
        (
            Dewi,
            Action::Pledge(Deal {
                backer: Dewi,
                ..deal
            }),
        ),
        (
            Shop,
            Action::PayIn {
                from: Shop,
                amount: 33,
            },
        ),
        (
            Ben,
            Action::Buy {
                price: 1_000,
                terms: Some(deal),
            },
        ),
        (Dewi, Action::Unpledge { backer: Dewi }),
        (
            Shop,
            Action::PayIn {
                from: Shop,
                amount: 77,
            },
        ),
        (Eve, Action::Sync),
        (Eve, Action::Claim { who: Ana }),
        (Eve, Action::Claim { who: Ben }),
        (Eve, Action::Claim { who: Citra }),
        (
            Ben,
            Action::Withdraw {
                to: Ben,
                amount: 61,
            },
        ),
    ];
    for (signer, action) in steps {
        w.ok(signer, action);
        assert_conserved(&w);
    }
    assert_eq!(w.held(), 0, "every unit has left again");
}

#[test]
fn rule_1_survives_unbooked_income_and_failed_calls() {
    let w = World::active(10);
    w.pay_in(5);
    let info = w.info();
    assert_eq!((info.cash, info.unbooked, w.held()), (0, 15, 15));

    // A refused call must not leave half of its work behind, not even the sync.
    w.refuses(
        Ana,
        Action::Offer {
            by: Ana,
            price: PURSE + 1,
        },
        Error::TokenFailed,
    );
    assert_eq!(w.info(), info);

    w.ok(Eve, Action::Sync);
    let info = w.info();
    assert_eq!((info.cash, info.unbooked), (15, 0));
    w.ok(Eve, Action::Sync);
    assert_eq!(w.info(), info, "income is booked once");
}

// Rule 2: two approvals

#[test]
fn rule_2_a_payment_needs_both_owners() {
    for (proposer, approver) in [(Ana, Ben), (Ben, Ana)] {
        let w = World::active(100);
        w.ok(
            proposer,
            Action::Propose {
                by: proposer,
                to: Eve,
                amount: 100,
            },
        );
        assert_eq!(w.held(), 100);
        w.ok(
            approver,
            Action::Approve {
                by: approver,
                id: 0,
            },
        );
        assert_eq!((w.held(), w.purse(Eve)), (0, PURSE + 100));
    }
}

#[test]
fn rule_2_one_owner_alone_moves_nothing() {
    let w = World::active(100);
    w.ok(
        Ana,
        Action::Propose {
            by: Ana,
            to: Ana,
            amount: 100,
        },
    );
    let attempts = [
        Action::Approve { by: Ana, id: 0 },
        Action::Approve { by: Ben, id: 0 },
        Action::Withdraw {
            to: Ana,
            amount: 100,
        },
        Action::Claim { who: Ana },
        Action::Reclaim,
        Action::Sell { price: 1_000 },
        Action::Expire,
        Action::Unpledge { backer: Ana },
    ];
    for action in attempts {
        assert!(w.act(Ana, action).is_err(), "{action:?}");
        assert_eq!(w.held(), 100);
    }
}

// Rule 3: fair price

#[test]
fn rule_3_the_seller_gets_the_price_and_the_buyer_pays_it() {
    // Ben sells to Ana.
    let w = World::offered(0, 1_000);
    w.ok(Ben, Action::Sell { price: 1_000 });
    w.published(&[Event::Settled {
        owner: Ana,
        leaver: Ben,
        price: 1_000,
        backer: None,
        timed_out: false,
    }]);
    assert_eq!((w.owed(Ana), w.owed(Ben)), (0, 1_000));
    assert_eq!(w.purse(Ana), PURSE - 1_000);

    // Ben buys alone.
    let w = World::offered(0, 1_000);
    w.ok(
        Ben,
        Action::Buy {
            price: 1_000,
            terms: None,
        },
    );
    w.published(&[Event::Settled {
        owner: Ben,
        leaver: Ana,
        price: 1_000,
        backer: None,
        timed_out: false,
    }]);
    assert_eq!(w.purse(Ben), PURSE - 1_000);
    assert_eq!((w.owed(Ana), w.owed(Ben)), (2_000, 0));

    // Ben buys with a backer. The 2,000 is the price plus Ana's own locked money.
    for amount in [1, 400, 999, 1_000] {
        let w = World::bought_with(deal(amount, 1, 1));
        w.published(&[Event::Settled {
            owner: Ben,
            leaver: Ana,
            price: 1_000,
            backer: Some(Citra),
            timed_out: false,
        }]);
        assert_eq!(w.purse(Ben), PURSE - (1_000 - amount));
        assert_eq!(w.purse(Citra), PURSE - amount);
        assert_eq!((w.owed(Ana), w.owed(Ben)), (2_000, 0));
    }
}

#[test]
fn rule_3_joint_money_does_not_change_the_price() {
    // An odd unit goes to the answerer, whoever that is.
    let w = World::offered(101, 1_000);
    assert_eq!((w.owed(Ana), w.owed(Ben)), (50, 51));
    w.pay_in(3);
    w.ok(
        Ben,
        Action::Buy {
            price: 1_000,
            terms: None,
        },
    );
    assert_eq!((w.owed(Ana), w.owed(Ben)), (50 + 1 + 2_000, 51 + 2));

    let w = World::active(101);
    w.ok(
        Ben,
        Action::Offer {
            by: Ben,
            price: 1_000,
        },
    );
    assert_eq!((w.owed(Ana), w.owed(Ben)), (51, 50));
    w.ok(Ana, Action::Sell { price: 1_000 });
    assert_eq!((w.owed(Ana), w.owed(Ben)), (1_051, 50));

    // Ben cannot pay less by leaning on a pledge that is not there.
    let w = World::offered(0, 1_000);
    w.refuses(
        Ben,
        Action::Buy {
            price: 1_000,
            terms: Some(deal(999, 1, 1)),
        },
        Error::PledgeNotFound,
    );
    assert_eq!((w.state(), w.purse(Ben)), (State::Offered, PURSE));
}

// Rule 4: one ending

#[test]
fn rule_4_at_any_moment_exactly_one_kind_of_ending_is_allowed() {
    for time in [0, 1, WINDOW - 1, WINDOW, WINDOW + 1, 10 * WINDOW] {
        for answer in [
            Action::Sell { price: 1_000 },
            Action::Buy {
                price: 1_000,
                terms: None,
            },
        ] {
            let try_ending = |signer, action| {
                let w = World::offered(10, 1_000);
                w.set_time(START + time);
                w.act(signer, action).is_ok()
            };
            let answered = try_ending(Ben, answer);
            let expired = try_ending(Eve, Action::Expire);
            assert!(answered != expired, "at {time}: {answered} {expired}");
            assert_eq!(answered, time <= WINDOW);
        }
    }
}

#[test]
fn rule_4_a_settled_account_cannot_be_settled_or_offered_again() {
    for ending in [
        Action::Sell { price: 1_000 },
        Action::Buy {
            price: 1_000,
            terms: None,
        },
        Action::Expire,
    ] {
        let w = World::offered(10, 1_000);
        if ending == Action::Expire {
            w.pass_deadline();
        }
        w.ok(Ben, ending);
        let bought = matches!(ending, Action::Buy { .. });
        w.published(&[
            // Only a buy keeps Ben in.
            Event::Settled {
                owner: if bought { Ben } else { Ana },
                leaver: if bought { Ana } else { Ben },
                price: 1_000,
                backer: None,
                timed_out: ending == Action::Expire,
            },
        ]);
        let before = w.info();
        for late in [false, true] {
            if late {
                w.pass_deadline();
            }
            for who in [Ana, Ben] {
                for again in [
                    Action::Sell { price: 1_000 },
                    Action::Buy {
                        price: 1_000,
                        terms: None,
                    },
                    Action::Expire,
                    Action::Offer { by: who, price: 1 },
                    Action::Join,
                ] {
                    w.refuses(who, again, Error::WrongState);
                }
            }
        }
        assert_eq!(w.info(), before);
    }
}

// Rule 5: clean exit

#[test]
fn rule_5_the_leaver_receives_exactly_what_is_owed() {
    let w = World::offered(100, 1_000);
    w.ok(
        Ben,
        Action::Buy {
            price: 1_000,
            terms: None,
        },
    );
    let owed = w.owed(Ana);
    assert_eq!(owed, 50 + 2_000);
    let before = w.purse(Ana);
    w.pay_in(500);
    w.ok(Ana, Action::Claim { who: Ana });
    // The new income is booked for Ben in the same call.
    w.published(&[
        Event::IncomeBooked {
            amount: 500,
            to_backer: 0,
        },
        Event::Claimed {
            who: Ana,
            amount: 2_050,
        },
    ]);
    assert_eq!(w.purse(Ana), before + owed);
    w.refuses(Ana, Action::Claim { who: Ana }, Error::NothingOwed);
    assert_eq!(w.info().cash, 500, "later income is the owner's");
}

#[test]
fn rule_5_the_leaver_has_no_way_back_in() {
    // Both ways round: the offerer leaves, and the answerer leaves.
    for (ending, owner, leaver) in [
        (
            Action::Buy {
                price: 1_000,
                terms: None,
            },
            Ben,
            Ana,
        ),
        (Action::Sell { price: 1_000 }, Ana, Ben),
    ] {
        let w = World::offered(100, 1_000);
        w.ok(Ben, ending);
        w.ok(leaver, Action::Claim { who: leaver });
        w.pay_in(500);
        let (held, purse) = (w.held(), w.purse(leaver));
        for action in [
            Action::Withdraw {
                to: leaver,
                amount: 1,
            },
            Action::Claim { who: leaver },
            Action::Propose {
                by: leaver,
                to: leaver,
                amount: 1,
            },
            Action::Approve { by: leaver, id: 0 },
            Action::Reclaim,
            Action::Unpledge { backer: leaver },
        ] {
            assert!(w.act(leaver, action).is_err(), "{action:?}");
        }
        assert_eq!((w.held(), w.purse(leaver)), (held, purse));
        w.ok(
            owner,
            Action::Withdraw {
                to: owner,
                amount: 500,
            },
        );
    }
}

// Rule 6: backer bounds

#[test]
fn rule_6_the_lien_pays_its_share_and_stops_at_the_cap() {
    let w = World::bought_with(deal(500, 2_000, 50));
    let mut expected = 0;
    for income in [100, 1, 4, 5, 6, 100, 100] {
        w.pay_in(income);
        w.ok(Eve, Action::Sync);
        // One fifth, rounded up, until 50 has been paid.
        let to_backer = ((income + 4) / 5).min(50 - expected);
        w.published(&[Event::IncomeBooked {
            amount: income,
            to_backer,
        }]);
        expected += to_backer;
        assert_eq!((w.info().paid, w.owed(Citra)), (expected, expected));
    }
    assert_eq!(expected, 50);
    let cash = w.info().cash;
    w.pay_in(1_000);
    w.ok(Eve, Action::Sync);
    assert_eq!((w.owed(Citra), w.info().cash), (50, cash + 1_000));
}

#[test]
fn rule_6_unused_pledges_come_back_in_full_after_every_ending() {
    let used = deal(500, 100, 500);
    for ending in [
        Action::Sell { price: 1_000 },
        Action::Buy {
            price: 1_000,
            terms: None,
        },
        Action::Buy {
            price: 1_000,
            terms: Some(used),
        },
        Action::Expire,
    ] {
        let w = World::offered(10, 1_000);
        w.ok(Citra, Action::Pledge(used));
        w.ok(
            Dewi,
            Action::Pledge(Deal {
                backer: Dewi,
                amount: 777,
                ..used
            }),
        );
        if ending == Action::Expire {
            w.pass_deadline();
        }
        w.ok(Ben, ending);
        w.ok(Dewi, Action::Unpledge { backer: Dewi });
        assert_eq!(w.purse(Dewi), PURSE);
        w.refuses(
            Dewi,
            Action::Unpledge { backer: Dewi },
            Error::PledgeNotFound,
        );
        if ending
            == (Action::Buy {
                price: 1_000,
                terms: Some(used),
            })
        {
            w.refuses(
                Citra,
                Action::Unpledge { backer: Citra },
                Error::PledgeNotFound,
            );
        } else {
            w.ok(Citra, Action::Unpledge { backer: Citra });
            assert_eq!(w.purse(Citra), PURSE);
        }
        assert_eq!(w.info().pledged, 0);
    }
}

// Rule 7: no hostages

#[test]
fn rule_7_broken_accounts_do_not_block_settling_or_other_claims() {
    let used = deal(1_000, 5_000, 500);
    for line in [Line::Frozen, Line::Full] {
        for ending in [
            Action::Sell { price: 1_000 },
            Action::Buy {
                price: 1_000,
                terms: Some(used),
            },
            Action::Expire,
        ] {
            let w = World::offered(100, 1_000);
            w.ok(Citra, Action::Pledge(used));
            w.ok(
                Dewi,
                Action::Pledge(Deal {
                    backer: Dewi,
                    ..used
                }),
            );
            for who in EVERYONE {
                w.set_line(who, line);
            }
            if ending == Action::Expire {
                w.pass_deadline();
            }
            // Ben buys with only Citra's money, so even his own account can be broken.
            w.ok(Ben, ending);

            // Only the person with the broken account waits, and loses nothing.
            w.set_line(Ben, Line::Working);
            w.refuses(Eve, Action::Claim { who: Ana }, Error::TokenFailed);
            w.ok(Eve, Action::Claim { who: Ben });
            w.set_line(Ana, Line::Working);
            w.ok(Eve, Action::Claim { who: Ana });
            w.refuses(Dewi, Action::Unpledge { backer: Dewi }, Error::TokenFailed);
            w.set_line(Dewi, Line::Working);
            w.ok(Dewi, Action::Unpledge { backer: Dewi });
        }
    }
}

#[test]
fn rule_7_a_person_without_a_trustline_blocks_only_themselves() {
    let mut w = World::new();
    w.without_trustline(Eve);
    w.ok(Ben, Action::Join);
    w.pay_in(100);
    w.ok(
        Ana,
        Action::Propose {
            by: Ana,
            to: Eve,
            amount: 40,
        },
    );
    w.refuses(Ben, Action::Approve { by: Ben, id: 0 }, Error::TokenFailed);
    assert!(w.client().payment(&0).is_some(), "the proposal is kept");

    w.ok(
        Ana,
        Action::Offer {
            by: Ana,
            price: 500,
        },
    );
    w.ok(Ben, Action::Sell { price: 500 });
    w.ok(Ana, Action::Claim { who: Ana });
    w.ok(Ben, Action::Claim { who: Ben });
}
