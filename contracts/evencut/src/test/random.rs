//! A million random actions, checked against a simple model and the seven rules
//! after every single one.

use std::{
    format, println,
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
    thread,
    time::Instant,
    vec::Vec,
};

use super::{event::Event, model::Model, world::*};
use crate::{Info, State};

/// One partnership per seed, from `FIRST_SEED` upwards.
const FIRST_SEED: u64 = 20_261_224_000;
const PARTNERSHIPS: u64 = 8_000;
const CALLS_EACH: u64 = 125;
const MIN_CALLS: u64 = 1_000_000;
/// Every ending must happen, and every function must succeed, this often.
const MIN_EACH: u64 = 1_000;
const MAX_THREADS: usize = 12;
/// The shortest and longest allowed, and what the site offers.
const WINDOWS: [u64; 5] = [3_600, 3 * DAY, 14 * DAY, 30 * DAY, 90 * DAY];
const DAY: u64 = 24 * 3_600;

const FUNCTIONS: [&str; 15] = [
    "join",
    "reclaim",
    "propose",
    "approve",
    "cancel_payment",
    "offer",
    "pledge",
    "unpledge",
    "sell",
    "buy",
    "expire",
    "claim",
    "withdraw",
    "sync",
    "direct payment",
];
const ENDINGS: [&str; 4] = ["sold", "bought alone", "bought with a backer", "timed out"];

#[derive(Clone, Default)]
struct Tally {
    calls: u64,
    succeeded: u64,
    clock_jumps: u64,
    trustline_changes: u64,
    functions: [u64; 15],
    endings: [u64; 4],
}

impl Tally {
    fn add(&mut self, other: &Self) {
        self.calls += other.calls;
        self.succeeded += other.succeeded;
        self.clock_jumps += other.clock_jumps;
        self.trustline_changes += other.trustline_changes;
        for (total, more) in self.functions.iter_mut().zip(other.functions) {
            *total += more;
        }
        for (total, more) in self.endings.iter_mut().zip(other.endings) {
            *total += more;
        }
    }

    fn record(&mut self, action: Action) {
        self.succeeded += 1;
        self.functions[function_index(action)] += 1;
        match action {
            Action::Sell { .. } => self.endings[0] += 1,
            Action::Buy { terms: None, .. } => self.endings[1] += 1,
            Action::Buy { terms: Some(_), .. } => self.endings[2] += 1,
            Action::Expire => self.endings[3] += 1,
            _ => {}
        }
    }
}

fn function_index(action: Action) -> usize {
    match action {
        Action::Join => 0,
        Action::Reclaim => 1,
        Action::Propose { .. } => 2,
        Action::Approve { .. } => 3,
        Action::CancelPayment { .. } => 4,
        Action::Offer { .. } => 5,
        Action::Pledge(_) => 6,
        Action::Unpledge { .. } => 7,
        Action::Sell { .. } => 8,
        Action::Buy { .. } => 9,
        Action::Expire => 10,
        Action::Claim { .. } => 11,
        Action::Withdraw { .. } => 12,
        Action::Sync => 13,
        Action::PayIn { .. } => 14,
    }
}

#[test]
fn a_million_random_actions_keep_every_rule() {
    let started = Instant::now();
    let next_seed = AtomicU64::new(0);
    let total = Mutex::new(Tally::default());
    let threads = thread::available_parallelism().map_or(1, |n| n.get().min(MAX_THREADS));
    thread::scope(|scope| {
        for _ in 0..threads {
            scope.spawn(|| {
                let _guard = StopOnPanic(&next_seed);
                let mut tally = Tally::default();
                loop {
                    let index = next_seed.fetch_add(1, Ordering::Relaxed);
                    if index >= PARTNERSHIPS {
                        break;
                    }
                    Partnership::new(FIRST_SEED + index).play(&mut tally);
                }
                total.lock().unwrap().add(&tally);
            });
        }
    });
    let total = total.into_inner().unwrap();

    println!(
        "seeds {FIRST_SEED}..={}, {} calls ({} succeeded), {} clock jumps, {} trustline changes, {:.0?} on {threads} threads",
        FIRST_SEED + PARTNERSHIPS - 1,
        total.calls,
        total.succeeded,
        total.clock_jumps,
        total.trustline_changes,
        started.elapsed(),
    );
    let mut too_few = Vec::new();
    let endings = ENDINGS.iter().zip(total.endings);
    for (name, count) in endings.chain(FUNCTIONS.iter().zip(total.functions)) {
        println!("  {name:<22}{count:>9}");
        if count < MIN_EACH {
            too_few.push(*name);
        }
    }
    // Jumps and trustline changes come on top of the million calls.
    assert!(total.calls >= MIN_CALLS, "only {} calls", total.calls);
    assert!(too_few.is_empty(), "not covered enough: {too_few:?}");
}

/// Hands out no more seeds once one has failed, so a failure shows up at once.
struct StopOnPanic<'a>(&'a AtomicU64);

impl Drop for StopOnPanic<'_> {
    fn drop(&mut self) {
        if thread::panicking() {
            self.0.store(PARTNERSHIPS, Ordering::Relaxed);
        }
    }
}

/// Everything visible from outside at one moment.
#[derive(Clone, Debug, PartialEq)]
struct Seen {
    info: Info,
    held: i128,
    owed: [i128; 6],
    pledges: [i128; 6],
    purse: [i128; 6],
}

fn look(world: &World) -> Seen {
    let money = world.everyones_money();
    Seen {
        info: world.info(),
        held: world.held(),
        owed: money.map(|(owed, _)| owed),
        pledges: money.map(|(_, pledged)| pledged),
        purse: EVERYONE.map(|who| world.purse(who)),
    }
}

struct Partnership {
    seed: u64,
    random: Random,
    world: World,
    model: Model,
    /// All tokens that exist, in and out of the account.
    supply: i128,
    settlements: u32,
}

impl Partnership {
    fn new(seed: u64) -> Self {
        let mut random = Random(seed);
        let window = WINDOWS[random.below(WINDOWS.len() as u64) as usize];
        // The customer always starts with money, so that something can happen.
        let without_line: Vec<Who> = [Ana, Ben, Citra, Dewi, Eve]
            .into_iter()
            .filter(|_| random.chance(15))
            .collect();
        let world = World::with(window, &without_line);
        let at = format!("seed {seed}, opening");
        world.published_by(&world.contract, &[Event::Opened { window }], &at);
        Self {
            seed,
            random,
            world,
            model: Model::new(window, &without_line),
            supply: PURSE * (6 - without_line.len() as i128),
            settlements: 0,
        }
    }

    fn play(mut self, tally: &mut Tally) {
        let mut before = look(&self.world);
        let mut calls = 0;
        while calls < CALLS_EACH {
            match self.random.below(100) {
                0..=5 => {
                    self.jump_clock();
                    tally.clock_jumps += 1;
                }
                6..=11 => {
                    self.change_a_trustline();
                    tally.trustline_changes += 1;
                }
                _ => {
                    let (signer, action) = self.choose();
                    let (succeeded, after) = self.step(&before, signer, action);
                    if succeeded {
                        tally.record(action);
                    }
                    before = after;
                    calls += 1;
                }
            }
        }
        tally.calls += calls;
        self.finish(before);
    }

    /// Runs one action on both the contract and the model and checks everything.
    fn step(&mut self, before: &Seen, signer: Option<Who>, action: Action) -> (bool, Seen) {
        let model_before = self.model.clone();
        let outcome = match signer {
            Some(signer) => self.world.act(signer, action),
            None => self.world.act_unsigned(action),
        };
        let succeeded = outcome.is_ok();
        let at = format!("seed {}, {signer:?} {action:?} -> {outcome:?}", self.seed);
        let expected = self.model.apply(signer, action);
        assert_eq!(succeeded, expected, "allowed or not: {at}");
        // Read before anything else is called. A refused call publishes nothing.
        let events = &self.model.events;
        self.world.published_by(&self.world.contract, events, &at);
        let after = look(&self.world);
        if !succeeded {
            assert_eq!(after, *before, "a refused call changed something: {at}");
        }
        self.compare_with_model(&after, &at);
        self.check_rules(
            before,
            &after,
            &model_before,
            signer,
            action,
            succeeded,
            &at,
        );
        (succeeded, after)
    }

    fn compare_with_model(&self, seen: &Seen, at: &str) {
        let model = &self.model;
        let info = &seen.info;
        let address = |who: Who| self.world.address(who);
        assert_eq!(info.state, model.state, "state: {at}");
        assert_eq!(
            (info.cash, info.locked, info.pledged, info.unbooked),
            (model.cash, model.locked, model.pledged(), model.unbooked()),
            "buckets: {at}"
        );
        assert_eq!(
            (seen.held, seen.owed, seen.purse),
            (model.held, model.owed, model.purse),
            "money: {at}"
        );
        let pledges = model.pledges.map(|p| p.map_or(0, |deal| deal.amount));
        assert_eq!(seen.pledges, pledges, "pledges: {at}");
        assert_eq!(info.payment_count as usize, model.payments.len(), "{at}");
        let offer = model
            .offer
            .map(|o| (address(o.offerer), o.price, o.deadline));
        let seen_offer = info.offerer.clone().map(|o| (o, info.price, info.deadline));
        assert_eq!(seen_offer, offer, "offer: {at}");
        assert_eq!(info.owner, model.owner.map(address), "owner: {at}");
        let lien = model
            .lien
            .map(|(deal, paid)| (address(deal.backer), deal.share_bps, deal.cap, paid));
        let seen_lien = info
            .backer
            .clone()
            .map(|backer| (backer, info.share_bps, info.cap, info.paid));
        assert_eq!(seen_lien, lien, "lien: {at}");
    }

    /// The seven rules, read from what the contract and token really did.
    #[allow(clippy::too_many_arguments)]
    fn check_rules(
        &mut self,
        before: &Seen,
        after: &Seen,
        model_before: &Model,
        signer: Option<Who>,
        action: Action,
        succeeded: bool,
        at: &str,
    ) {
        let was = before.info.state;
        let is = after.info.state;
        let gained = |who: Who| after.purse[who as usize] - before.purse[who as usize];
        let newly_owed = |who: Who| after.owed[who as usize] - before.owed[who as usize];

        // 1. Conservation.
        let info = &after.info;
        let buckets = info.cash + info.locked + info.pledged + info.owed;
        assert!(after.held >= buckets, "rule 1: {at}");
        if succeeded && !matches!(action, Action::PayIn { .. }) {
            assert_eq!(after.held, buckets, "rule 1, right after a sync: {at}");
        }
        assert_eq!(info.owed, after.owed.iter().sum::<i128>(), "rule 1: {at}");
        assert_eq!(
            info.pledged,
            after.pledges.iter().sum::<i128>(),
            "rule 1: {at}"
        );
        let everyone: i128 = after.purse.iter().sum();
        assert_eq!(everyone + after.held, self.supply, "rule 1: {at}");

        // 2. Two approvals.
        let left = before.held - after.held;
        if was == State::Active && left > 0 {
            match action {
                Action::Approve { by, id } => {
                    let payment = model_before.payments[id as usize].unwrap();
                    let owners = [payment.proposer, by];
                    assert!(owners == [Ana, Ben] || owners == [Ben, Ana], "rule 2: {at}");
                    assert_eq!(signer, Some(by), "rule 2: {at}");
                    assert_eq!(left, payment.amount, "rule 2: {at}");
                }
                // Left over from `reclaim`, before there were two owners.
                Action::Claim { who: Ana } => {
                    assert_eq!(left, before.owed[Ana as usize], "rule 2: {at}");
                }
                _ => panic!("rule 2: {at}"),
            }
        }

        // 3. Fair price.
        if was == State::Offered && is == State::Settled {
            let offer = model_before.offer.unwrap();
            let joint = before.info.cash + before.info.unbooked;
            let (offerer_half, answerer_half) = (joint / 2, joint - joint / 2);
            let (offerer_due, answerer_due) = match action {
                Action::Buy { terms, .. } => {
                    let backed = terms.map_or(0, |deal| deal.amount);
                    let paid = backed - gained(offer.answerer);
                    assert_eq!(paid, offer.price, "rule 3, the buyers pay: {at}");
                    // Their own locked money comes back next to the price.
                    (before.info.locked + offer.price, 0)
                }
                _ => {
                    assert_eq!(before.info.locked, offer.price, "rule 3: {at}");
                    (0, offer.price)
                }
            };
            assert_eq!(
                (newly_owed(offer.offerer), newly_owed(offer.answerer)),
                (offerer_half + offerer_due, answerer_half + answerer_due),
                "rule 3, the seller gets: {at}"
            );
        }

        // 4. One ending.
        if was != is {
            let forward = matches!(
                (was, is),
                (State::Pending, State::Active)
                    | (State::Active, State::Offered)
                    | (State::Offered, State::Settled)
            );
            assert!(forward, "rule 4: {at}");
            self.settlements += u32::from(is == State::Settled);
        }
        assert_eq!(
            self.settlements,
            u32::from(is == State::Settled),
            "rule 4: {at}"
        );
        // 4 and 7. Only the clock decides, however broken anybody's account is.
        if was == State::Offered {
            let offer = model_before.offer.unwrap();
            let in_time = model_before.now <= offer.deadline;
            match action {
                Action::Expire => assert_eq!(succeeded, !in_time, "rules 4 and 7: {at}"),
                Action::Sell { price }
                    if price == offer.price && signer == Some(offer.answerer) =>
                {
                    assert_eq!(succeeded, in_time, "rules 4 and 7: {at}");
                }
                Action::Buy { .. } if succeeded => assert!(in_time, "rule 4: {at}"),
                _ => {}
            }
        }

        // 5. Clean exit.
        if was == State::Settled {
            let offer = model_before.offer.unwrap();
            let owner = model_before.owner.unwrap();
            let leaver = if owner == offer.offerer {
                offer.answerer
            } else {
                offer.offerer
            };
            assert!(newly_owed(leaver) <= 0, "rule 5: {at}");
            if gained(leaver) > 0 {
                match action {
                    Action::Claim { .. } => {
                        assert_eq!(gained(leaver), before.owed[leaver as usize], "rule 5: {at}");
                    }
                    // A gift from the new owner.
                    Action::Withdraw { .. } => assert_eq!(signer, Some(owner), "rule 5: {at}"),
                    _ => panic!("rule 5: {at}"),
                }
            }
        }

        // 6. Backer bounds.
        assert!(info.paid <= info.cap, "rule 6: {at}");
        if let Action::Unpledge { backer } = action {
            let pledged = before.pledges[backer as usize];
            let due = was == State::Settled && signer == Some(backer) && pledged > 0;
            if due && model_before.can_receive(backer, pledged) {
                assert!(succeeded, "rule 6: {at}");
            }
            if succeeded {
                assert_eq!(gained(backer), pledged, "rule 6: {at}");
            }
        }

        // 7. No hostages: a claim depends only on the claimer's own account.
        if let Action::Claim { who } = action {
            let owed = before.owed[who as usize];
            let is_backer = model_before
                .lien
                .is_some_and(|(deal, _)| deal.backer == who);
            // A backer's debt may still grow in this very call, so it is not known here.
            let known = !is_backer || before.info.unbooked == 0;
            if owed > 0 && known {
                let working = model_before.can_receive(who, owed);
                assert_eq!(succeeded, working, "rule 7: {at}");
            }
        }
    }

    /// However the partnership went, everybody can leave with all of their money.
    fn finish(mut self, mut before: Seen) {
        if before.info.state == State::Offered {
            let deadline = before.info.deadline;
            self.set_time(self.model.now.max(deadline + 1));
            // Trustlines are still as broken as they were.
            before = self.must(&before, None, Action::Expire);
        }
        for who in EVERYONE {
            self.world.set_line(who, Line::Working);
            self.model.set_line(who, Line::Working);
        }
        before = self.must(&before, None, Action::Sync);
        if before.info.state != State::Settled {
            return;
        }
        for who in EVERYONE {
            if before.owed[who as usize] > 0 {
                before = self.must(&before, None, Action::Claim { who });
            }
            if before.pledges[who as usize] > 0 {
                before = self.must(&before, Some(who), Action::Unpledge { backer: who });
            }
        }
        let owner = self.model.owner.unwrap();
        let amount = before.info.cash;
        if amount > 0 {
            before = self.must(&before, Some(owner), Action::Withdraw { to: owner, amount });
        }
        assert_eq!(before.held, 0, "seed {}: money is stuck", self.seed);
    }

    fn must(&mut self, before: &Seen, signer: Option<Who>, action: Action) -> Seen {
        let (succeeded, after) = self.step(before, signer, action);
        assert!(succeeded, "seed {}: {action:?} must work", self.seed);
        after
    }

    // Choosing what happens next

    fn set_time(&mut self, time: u64) {
        self.world.set_time(time);
        self.model.now = time;
    }

    fn jump_clock(&mut self) {
        let now = self.model.now;
        let mut time = now + self.random.below(self.model.window / 2);
        if let (State::Offered, Some(offer)) = (self.model.state, self.model.offer) {
            // Mostly the two seconds that matter.
            time = match self.random.below(4) {
                0 => offer.deadline,
                1 | 2 => offer.deadline + 1,
                _ => time,
            };
        }
        self.set_time(time.max(now));
    }

    fn change_a_trustline(&mut self) {
        let who = self.random.person();
        let line = match self.random.below(5) {
            0 => Line::Frozen,
            1 => Line::Full,
            _ => Line::Working,
        };
        self.world.set_line(who, line);
        self.model.set_line(who, line);
    }

    /// Mostly something that makes sense now, sometimes anything by anyone.
    fn choose(&mut self) -> (Option<Who>, Action) {
        match self.random.below(10) {
            0 => (Some(self.random.person()), self.any_action()),
            1 => {
                // The right action by the wrong person, or with no signature.
                let (_, action) = self.sensible_action();
                let signer = self.random.person();
                (self.random.chance(80).then_some(signer), action)
            }
            _ => {
                let (signer, action) = self.sensible_action();
                (Some(signer), action)
            }
        }
    }

    fn sensible_action(&mut self) -> (Who, Action) {
        let roll = self.random.below(100);
        let anyone = self.random.person();
        let amount = self.random.amount();
        let pay_in = (
            anyone,
            Action::PayIn {
                from: anyone,
                amount,
            },
        );
        let someone_owed = self.random.person();
        let claim = (anyone, Action::Claim { who: someone_owed });
        match self.model.state {
            State::Pending => match roll {
                0..=24 => (Ben, Action::Join),
                25..=49 => (Ana, Action::Reclaim),
                50..=79 => pay_in,
                80..=89 => (anyone, Action::Claim { who: Ana }),
                _ => (anyone, Action::Sync),
            },
            State::Active => {
                let by = self.random.owner();
                let id = self.random.payment_id(self.model.payments.len());
                let proposer = self.model.payments.get(id as usize).copied().flatten();
                let approver = match proposer.map(|payment| payment.proposer) {
                    Some(Ana) => Ben,
                    _ => Ana,
                };
                match roll {
                    0..=24 => (
                        by,
                        Action::Propose {
                            by,
                            to: anyone,
                            amount,
                        },
                    ),
                    25..=49 => (approver, Action::Approve { by: approver, id }),
                    50..=57 => (by, Action::CancelPayment { by, id }),
                    58..=80 => pay_in,
                    81..=87 => (by, Action::Offer { by, price: amount }),
                    88..=93 => claim,
                    _ => (anyone, Action::Sync),
                }
            }
            State::Offered => {
                let offer = self.model.offer.unwrap();
                let answerer = offer.answerer;
                // Now and then the price is not the offered one.
                let price = offer.price + i128::from(self.random.chance(5));
                match roll {
                    0..=29 => {
                        let deal = self.random.deal(offer.price);
                        (deal.backer, Action::Pledge(deal))
                    }
                    30..=35 => (answerer, Action::Sell { price }),
                    36..=37 => (answerer, Action::Buy { price, terms: None }),
                    38..=49 => (
                        answerer,
                        Action::Buy {
                            price,
                            terms: self.a_pledge(),
                        },
                    ),
                    50..=59 => (anyone, Action::Expire),
                    60..=79 => pay_in,
                    80..=94 => claim,
                    _ => (anyone, Action::Sync),
                }
            }
            State::Settled => {
                let owner = self.model.owner.unwrap();
                match roll {
                    0..=34 => pay_in,
                    35..=54 => (owner, Action::Withdraw { to: anyone, amount }),
                    55..=79 => claim,
                    80..=89 => (anyone, Action::Unpledge { backer: anyone }),
                    _ => (anyone, Action::Sync),
                }
            }
        }
    }

    /// One of the open pledges, at times with a detail changed.
    fn a_pledge(&mut self) -> Option<Deal> {
        let open: Vec<Deal> = self.model.pledges.iter().flatten().copied().collect();
        if open.is_empty() {
            return None;
        }
        let mut deal = open[self.random.below(open.len() as u64) as usize];
        match self.random.below(20) {
            0 => deal.amount -= 1,
            1 => deal.share_bps += 1,
            2 => deal.cap += 1,
            _ => {}
        }
        Some(deal)
    }

    fn any_action(&mut self) -> Action {
        let random = &mut self.random;
        let (by, to, amount) = (random.person(), random.person(), random.amount());
        let id = random.payment_id(self.model.payments.len());
        match random.below(15) {
            0 => Action::Join,
            1 => Action::Reclaim,
            2 => Action::Propose { by, to, amount },
            3 => Action::Approve { by, id },
            4 => Action::CancelPayment { by, id },
            5 => Action::Offer { by, price: amount },
            6 => Action::Pledge(Deal {
                backer: by,
                ..random.deal(amount)
            }),
            7 => Action::Unpledge { backer: by },
            8 => Action::Sell { price: amount },
            9 => {
                let deal = random.deal(amount);
                let terms = random.chance(50).then_some(deal);
                Action::Buy {
                    price: amount,
                    terms,
                }
            }
            10 => Action::Expire,
            11 => Action::Claim { who: by },
            12 => Action::Withdraw { to, amount },
            13 => Action::Sync,
            _ => Action::PayIn { from: by, amount },
        }
    }
}

/// SplitMix64: small, fast and the same on every machine.
struct Random(u64);

impl Random {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ (z >> 31)
    }

    fn below(&mut self, limit: u64) -> u64 {
        self.next() % limit
    }

    fn chance(&mut self, percent: u64) -> bool {
        self.below(100) < percent
    }

    fn person(&mut self) -> Who {
        EVERYONE[self.below(6) as usize]
    }

    fn owner(&mut self) -> Who {
        [Ana, Ben][self.below(2) as usize]
    }

    /// Mostly ordinary, often tiny, sometimes nonsense or more than anyone has.
    fn amount(&mut self) -> i128 {
        match self.below(40) {
            0 => 0,
            1 => -1,
            2 => 2 * PURSE,
            3..=8 => 1,
            9..=16 => 1 + i128::from(self.below(10)),
            _ => 1 + i128::from(self.below(3_000)),
        }
    }

    fn deal(&mut self, price: i128) -> Deal {
        let backer = if self.chance(95) {
            [Citra, Dewi, Eve, Shop][self.below(4) as usize]
        } else {
            self.person()
        };
        let amount = match self.below(20) {
            0 => price + 1,
            1 => 0,
            2..=6 => price,
            _ => 1 + i128::from(self.below(price.clamp(1, i64::MAX.into()) as u64)),
        };
        let share_bps = match self.below(20) {
            0 => 0,
            1 => 10_001,
            2 => 1,
            3 => 10_000,
            _ => 1 + self.below(10_000) as u32,
        };
        let cap = self.amount();
        Deal {
            backer,
            amount,
            share_bps,
            cap,
        }
    }

    /// Usually the newest payment, which is the most likely to be open.
    fn payment_id(&mut self, count: usize) -> u32 {
        let count = count as u64;
        let id = if count > 0 && self.chance(60) {
            count - 1
        } else {
            self.below(count + 1)
        };
        id as u32
    }
}
