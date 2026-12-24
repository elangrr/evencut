//! The fourteen cheating cases of `docs/TESTS.md`. Each runs the attack.

use soroban_sdk::IntoVal;

use super::world::*;
use crate::{Error, State};

const DEAL: Deal = Deal {
    backer: Citra,
    amount: 600,
    share_bps: 2_000,
    cap: 900,
};

#[test]
fn case_01_offerer_breaks_their_trustline_to_block_a_buy() {
    for line in [Line::Frozen, Line::Full] {
        let w = World::offered(100, 1_000);
        w.set_line(Ana, line);
        w.ok(Ben, Action::Buy(None));
        assert_eq!(w.info().owner, Some(w.address(Ben)));
        w.refuses(Eve, Action::Claim { who: Ana }, Error::TokenFailed);
        // Her money waits for her.
        w.set_line(Ana, Line::Working);
        w.ok(Eve, Action::Claim { who: Ana });
        assert_eq!(w.purse(Ana), PURSE + 1_000 + 50);
    }
}

#[test]
fn case_02_offerer_drains_the_account_before_or_after_offering() {
    let drain = |w: &World| {
        for action in [
            Action::Withdraw {
                to: Ana,
                amount: 100,
            },
            Action::Approve { by: Ana, id: 0 },
            Action::Reclaim,
        ] {
            assert!(w.act(Ana, action).is_err(), "{action:?}");
        }
    };
    let w = World::active(100);
    w.ok(
        Ana,
        Action::Propose {
            by: Ana,
            to: Ana,
            amount: 100,
        },
    );
    drain(&w);
    assert_eq!(w.held(), 100);

    w.ok(
        Ana,
        Action::Offer {
            by: Ana,
            price: 1_000,
        },
    );
    drain(&w);
    // She can take her own half and nothing else. Ben's half and the price stay.
    w.ok(Ana, Action::Claim { who: Ana });
    w.refuses(Ana, Action::Claim { who: Ana }, Error::NothingOwed);
    assert_eq!((w.owed(Ben), w.info().locked), (50, 1_000));
    assert_eq!(w.held(), 1_050);
}

#[test]
fn case_03_old_payment_is_approved_after_an_offer_opens() {
    let w = World::active(100);
    w.ok(
        Ana,
        Action::Propose {
            by: Ana,
            to: Ana,
            amount: 100,
        },
    );
    w.ok(
        Ben,
        Action::Propose {
            by: Ben,
            to: Ben,
            amount: 100,
        },
    );
    w.ok(
        Ana,
        Action::Offer {
            by: Ana,
            price: 1_000,
        },
    );
    let held = w.held();
    let approvals = [
        (Ben, Action::Approve { by: Ben, id: 0 }),
        (Ana, Action::Approve { by: Ana, id: 1 }),
    ];
    for (who, approve) in approvals {
        w.refuses(who, approve, Error::WrongState);
    }
    w.ok(Ben, Action::Sell);
    for (who, approve) in approvals {
        w.refuses(who, approve, Error::WrongState);
    }
    assert_eq!(w.held(), held);
}

#[test]
fn case_04_proposer_approves_their_own_payment() {
    for who in [Ana, Ben] {
        let w = World::active(100);
        w.ok(
            who,
            Action::Propose {
                by: who,
                to: who,
                amount: 100,
            },
        );
        w.refuses(who, Action::Approve { by: who, id: 0 }, Error::OwnProposal);
        let other = if who == Ana { Ben } else { Ana };
        // Claiming to be the other owner fails on the signature.
        assert_eq!(w.act(who, Action::Approve { by: other, id: 0 }), UNSIGNED);
        assert_eq!(w.held(), 100);
    }
}

#[test]
fn case_05_backer_pulls_a_pledge_before_the_offer_ends() {
    let w = World::offered(0, 1_000);
    w.ok(Citra, Action::Pledge(DEAL));
    for time in [START, START + WINDOW, START + WINDOW + 1] {
        w.set_time(time);
        w.refuses(Citra, Action::Unpledge { backer: Citra }, Error::WrongState);
        w.refuses(Citra, Action::Claim { who: Citra }, Error::NothingOwed);
    }
    w.set_time(START + WINDOW);
    w.ok(Ben, Action::Buy(Some(DEAL)));
}

#[test]
fn case_06_backer_changes_terms_before_the_buy() {
    let w = World::offered(0, 1_000);
    w.ok(Citra, Action::Pledge(DEAL));
    let worse = Deal {
        share_bps: 9_000,
        ..DEAL
    };
    w.refuses(Citra, Action::Pledge(worse), Error::PledgeExists);

    // Whatever differs from what Ben agreed to, the buy is refused.
    let different = [
        Deal {
            amount: 601,
            ..DEAL
        },
        Deal {
            amount: 599,
            ..DEAL
        },
        worse,
        Deal {
            share_bps: 1_999,
            ..DEAL
        },
        Deal { cap: 901, ..DEAL },
        Deal { cap: 899, ..DEAL },
    ];
    for deal in different {
        w.refuses(Ben, Action::Buy(Some(deal)), Error::TermsMismatch);
    }
    let someone_else = Deal {
        backer: Dewi,
        ..DEAL
    };
    w.refuses(Ben, Action::Buy(Some(someone_else)), Error::PledgeNotFound);
    assert_eq!((w.state(), w.purse(Ben)), (State::Offered, PURSE));
    w.ok(Ben, Action::Buy(Some(DEAL)));
}

#[test]
fn case_07_leaver_withdraws_approves_or_offers_after_settling() {
    let w = World::active(100);
    w.ok(
        Ben,
        Action::Propose {
            by: Ben,
            to: Ben,
            amount: 100,
        },
    );
    w.ok(
        Ana,
        Action::Offer {
            by: Ana,
            price: 1_000,
        },
    );
    w.ok(Ben, Action::Buy(None));
    w.pay_in(500);
    assert_eq!(
        w.act(Ana, Action::Withdraw { to: Ana, amount: 1 }),
        UNSIGNED
    );
    for action in [
        Action::Approve { by: Ana, id: 0 },
        Action::Offer { by: Ana, price: 1 },
        Action::Propose {
            by: Ana,
            to: Ana,
            amount: 1,
        },
    ] {
        w.refuses(Ana, action, Error::WrongState);
    }
    w.ok(
        Ben,
        Action::Withdraw {
            to: Ben,
            amount: 500,
        },
    );
}

#[test]
fn case_08_owner_withdraws_income_before_the_backers_share_is_booked() {
    let w = World::bought_with(DEAL);
    w.pay_in(100);
    assert_eq!(w.info().unbooked, 100, "nothing is booked yet");
    w.refuses(
        Ben,
        Action::Withdraw {
            to: Ben,
            amount: 100,
        },
        Error::InsufficientCash,
    );
    w.ok(
        Ben,
        Action::Withdraw {
            to: Ben,
            amount: 80,
        },
    );
    // Citra's 20 is still here, next to the 2,000 Ana has not claimed yet.
    assert_eq!((w.owed(Citra), w.held()), (20, 2_020));
}

#[test]
fn case_09_lien_is_paid_past_its_cap_or_dodged_with_tiny_payments() {
    // Single units: a fifth of 1 rounds up, so the backer is never shortchanged.
    let w = World::bought_with(Deal { cap: 3, ..DEAL });
    for paid in [1, 2, 3, 3, 3] {
        w.pay_in(1);
        w.ok(Eve, Action::Sync);
        assert_eq!(w.owed(Citra), paid);
    }
    // One huge payment, and claiming in between, do not get past the cap either.
    let w = World::bought_with(DEAL);
    w.pay_in(4_000);
    w.ok(Citra, Action::Claim { who: Citra });
    w.pay_in(PURSE - 4_000);
    w.ok(Eve, Action::Sync);
    w.ok(Citra, Action::Claim { who: Citra });
    w.refuses(Citra, Action::Claim { who: Citra }, Error::NothingOwed);
    assert_eq!(w.purse(Citra), PURSE - DEAL.amount + DEAL.cap);
}

#[test]
fn case_10_offer_is_answered_twice_or_answered_and_expired() {
    let answers = [Action::Sell, Action::Buy(None), Action::Buy(Some(DEAL))];
    for first in answers {
        let w = World::offered(0, 1_000);
        w.ok(Citra, Action::Pledge(DEAL));
        w.ok(Ben, first);
        let before = (w.info(), w.everyones_money());
        for second in answers {
            w.refuses(Ben, second, Error::WrongState);
        }
        w.pass_deadline();
        w.refuses(Eve, Action::Expire, Error::WrongState);
        assert_eq!((w.info(), w.everyones_money()), before);
    }
    let w = World::offered(0, 1_000);
    w.pass_deadline();
    w.ok(Eve, Action::Expire);
    for second in [Action::Sell, Action::Buy(None), Action::Expire] {
        w.refuses(Ben, second, Error::WrongState);
    }
}

#[test]
fn case_11_someone_claims_another_persons_money() {
    let w = World::offered(100, 1_000);
    w.ok(Ben, Action::Sell);
    // `claim` has no destination, so the money can only go to the person it belongs to.
    w.refuses(Eve, Action::Claim { who: Eve }, Error::NothingOwed);
    w.ok(Eve, Action::Claim { who: Ben });
    assert_eq!((w.purse(Eve), w.purse(Ben)), (PURSE, PURSE + 1_050));
    // Adding a destination of one's own is not accepted.
    let args = (w.address(Ana), w.address(Eve)).into_val(&w.env);
    assert_eq!(w.call(Eve, "claim", args), UNSIGNED);
    assert_eq!((w.purse(Eve), w.owed(Ana)), (PURSE, 50));
}

#[test]
fn case_12_money_arrives_just_before_settling() {
    for ending in [Action::Sell, Action::Buy(None), Action::Expire] {
        let w = World::offered(0, 1_000);
        if ending == Action::Expire {
            w.pass_deadline();
        }
        w.pay_in(101);
        w.ok(Ben, ending);
        // It was earned together, so it is shared, with the odd unit to the answerer.
        let (ana, ben) = match ending {
            Action::Buy(_) => (2_000 + 50, 51),
            _ => (50, 1_000 + 51),
        };
        assert_eq!((w.owed(Ana), w.owed(Ben)), (ana, ben), "{ending:?}");
        assert_eq!(w.info().cash, 0);
    }
}

#[test]
fn case_13_partner_never_joins_and_money_has_arrived() {
    let w = World::new();
    w.pay_in(100);
    for who in [Ben, Eve] {
        assert_eq!(w.act(who, Action::Reclaim), UNSIGNED);
    }
    w.ok(Ana, Action::Reclaim);
    w.ok(Ana, Action::Claim { who: Ana });
    assert_eq!((w.purse(Ana), w.held()), (PURSE + 100, 0));
    // It works again, and Ben can still join afterwards.
    w.pay_in(5);
    w.ok(Ana, Action::Reclaim);
    w.ok(Ben, Action::Join);
    assert_eq!(w.owed(Ana), 5);
}

#[test]
fn case_14_smallest_amounts_lose_nothing() {
    // One unit of joint money, a price of one unit, a pledge of one unit.
    let w = World::offered(1, 1);
    assert_eq!((w.owed(Ana), w.owed(Ben)), (0, 1));
    let tiny = Deal {
        amount: 1,
        share_bps: 1,
        cap: 1,
        ..DEAL
    };
    w.ok(Citra, Action::Pledge(tiny));
    w.pay_in(1);
    w.ok(Ben, Action::Buy(Some(tiny)));
    w.pay_in(1);
    w.ok(Eve, Action::Sync);
    assert_eq!((w.owed(Ana), w.owed(Ben), w.owed(Citra)), (2, 2, 1));
    for who in [Ana, Ben, Citra] {
        w.ok(Eve, Action::Claim { who });
    }
    assert_eq!((w.held(), w.info().cash), (0, 0));
}

#[test]
fn case_14_largest_amounts_do_not_overflow_or_freeze_the_account() {
    let price = i128::MAX / 2;
    let w = World::with_contract_wallets();
    w.mint(&w.address(Ana), price);
    w.mint(&w.address(Ben), price);
    w.mint(&w.address(Citra), price);
    w.ok(Ben, Action::Join);
    w.ok(Ana, Action::Offer { by: Ana, price });
    let deal = Deal {
        amount: price,
        share_bps: 10_000,
        cap: i128::MAX,
        ..DEAL
    };
    w.ok(Citra, Action::Pledge(deal));
    w.ok(Ben, Action::Buy(Some(deal)));
    // Both halves together are one below the largest number.
    assert_eq!(w.owed(Ana), i128::MAX - 1);
    w.ok(Eve, Action::Claim { who: Ana });
    assert_eq!((w.purse(Ana), w.held()), (i128::MAX - 1, 0));

    // Income so large that `income * share` would not fit.
    w.mint(&w.contract, i128::MAX);
    w.ok(Eve, Action::Sync);
    assert_eq!((w.owed(Citra), w.info().cash), (i128::MAX, 0));

    // The same with a small share: an exact, rounded-up third of a percent.
    let w = World::with_contract_wallets();
    w.mint(&w.address(Ana), 1);
    w.mint(&w.address(Citra), 1);
    w.ok(Ben, Action::Join);
    w.ok(Ana, Action::Offer { by: Ana, price: 1 });
    let deal = Deal {
        amount: 1,
        share_bps: 33,
        cap: i128::MAX,
        ..DEAL
    };
    w.ok(Citra, Action::Pledge(deal));
    w.ok(Ben, Action::Buy(Some(deal)));
    w.ok(Eve, Action::Claim { who: Ana });
    w.mint(&w.contract, i128::MAX);
    w.ok(Eve, Action::Sync);
    let share = 561_465_905_419_548_464_714_568_102_262_417_549;
    assert_eq!(w.owed(Citra), share);
    assert_eq!(w.info().cash, i128::MAX - share);
    w.ok(
        Ben,
        Action::Withdraw {
            to: Ben,
            amount: i128::MAX - share,
        },
    );
}
