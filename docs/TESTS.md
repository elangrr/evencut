# Test plan, fixed before the contract was written

Baseline on 2026-12-24: no code and no tests.

This list can grow. Removing a test, weakening an assertion or lowering a count needs the project owner's agreement. Results are reported as `tested` or `broken`, never `proven`.

## 1. Rule tests
At least one passing test and one test that tries to break it, for each of the seven rules in `CONTRACT.md`. Every function is also tested in every wrong state, by every wrong caller, and at both sides of the deadline (`deadline`, `deadline + 1`). Wrong-caller tests use specific signatures, not "allow everything".

## 2. Cheating tests
Each one runs the attack and asserts that it fails or gains nothing:
1. The offerer breaks their own trustline to block a `buy`.
2. The offerer drains the account before or after offering.
3. An old payment proposal is approved after an offer opens.
4. A proposer approves their own payment.
5. A backer promises money, then pulls it before the deadline.
6. A backer changes terms between the answerer's decision and `buy`.
7. The leaver withdraws, approves or offers after settling.
8. The owner withdraws income before the backer's share is booked.
9. A lien is paid past its cap, or dodged with tiny payments.
10. An offer is answered twice, or answered and expired.
11. Someone claims another person's money to a different address.
12. Money arrives while an offer is open, just before it settles.
13. The partner never joins and money has already arrived.
14. Very large and very small amounts (1 unit, odd units, near the `i128` limit) overflow or lose a unit.

## 3. Random actions
- At least **1,000,000** random actions, split over many partnerships with fixed, printed seeds.
- Actions include wrong callers, wrong states, clock jumps, direct payments and broken trustlines.
- Rules 1 to 7 are checked against a separate simple model after every action.
- The run fails unless each ending (sold, bought alone, bought with a backer, timed out) happened at least 1,000 times, and every function succeeded at least 1,000 times. This stops an empty run from passing.
- It runs in parallel and should finish in a few minutes at most.

## 4. Live demo check
`scripts/demo-check` plays the full public demo on testnet **50 times** through the site's own server routes, with 0 failures. It reports the median and slowest time. Target: the visitor's part takes under 90 seconds.

## Added after the security review on 2026-12-24
The review was done by a separate AI model that tried to steal or freeze money. It was not a professional audit.

- Event contents are checked against the model, not only event names. The review planted 16 faults and the 6 that survived were all wrong values in events.
- A signature for one price cannot settle an offer at another price.
- A constructor call without the founder's signature is refused.
- The largest allowed price can still be claimed by an ordinary Stellar account.
