# EvenCut contract

One contract instance per partnership. Its address is the account: anyone can pay into it with an ordinary token transfer.

People: **founder** and **partner** (the two 50/50 owners), and an optional **backer**. When an offer is open, the one who made it is the **offerer** and the other is the **answerer**.

## States

`Pending` (partner has not joined) → `Active` → `Offered` → `Settled`. There is no way back, and each instance has at most one offer in its life.

## Money buckets

The contract tracks every unit it holds in exactly one bucket:

| Bucket | Meaning |
|---|---|
| `cash` | joint money while Pending, Active or Offered; the owner's money once Settled |
| `locked` | the offerer's price while Offered |
| `pledged` | sum of all backer pledges not used and not returned |
| `owed` | sum of amounts set aside for people to claim |

`sync` books new income: `new = token.balance(self) - cash - locked - pledged - owed`.
- Pending, Active, Offered: all of `new` goes to `cash`.
- Settled with a lien: the backer gets `min(ceil(new * share_bps / 10000), cap - paid)` added to their `owed`, the rest goes to `cash`.
- Settled without a lien: all of it goes to `cash`.
- `new <= 0`: do nothing.

Every state-changing function calls `sync` first, before any transfer.

## Functions

Amounts are `i128` in the token's smallest unit. Every failure returns a typed error. "auth" means `require_auth` on that address.

| Function | Who | State | Effect |
|---|---|---|---|
| `__constructor(founder, partner, token, answer_window: u64)` | founder auth | none | founder and partner differ and neither is this contract; window is 1 hour to 90 days. State Pending. |
| `join()` | partner auth | Pending | state Active |
| `reclaim()` | founder auth | Pending | moves `cash` to the founder's `owed`, so money sent before the partner joins is never stuck |
| `propose(by, to, amount) -> u32` | either owner | Active | stores a payment proposal |
| `approve(by, id)` | the other owner, never the proposer | Active | pays `amount` from `cash` to `to`, deletes the proposal |
| `cancel_payment(by, id)` | either owner | Active | deletes the proposal |
| `offer(by, price)` | either owner | Active | splits `cash` evenly into both owners' `owed` (odd unit to the answerer), pulls `price` from `by` into `locked`, sets `deadline = now + window`, state Offered. Open proposals can no longer be approved. |
| `pledge(backer, amount, share_bps, cap)` | backer auth | Offered, `now <= deadline` | pulls `amount` into `pledged`. Backer is not an owner, has no open pledge, `0 < amount <= price`, `1 <= share_bps <= 10000`, `cap > 0`. |
| `unpledge(backer)` | backer auth | Settled | returns an unused pledge. A pledge is firm until the offer ends, so nobody can promise money and pull it at the last minute. |
| `sell(price)` | answerer auth | Offered, `now <= deadline` | `price` must equal the open offer's price. Settle: offerer owns, `price` goes to the answerer's `owed` |
| `buy(price, terms: Option<Terms>)` | answerer auth | Offered, `now <= deadline` | `price` must equal the open offer's price. `Terms { backer, amount, share_bps, cap }` must equal the stored pledge exactly. Pulls `price - amount` from the answerer. The offerer's `owed` grows by `2 * price` (the sale plus their own locked money). The pledge is used up and becomes the lien. Answerer owns. |
| `expire()` | anyone | Offered, `now > deadline` | same result as `sell` |
| `claim(who)` | anyone, pays only `who` | any | sends all of `who`'s `owed` to `who` |
| `withdraw(to, amount)` | owner auth | Settled | pays from `cash` |
| `sync()` | anyone | any | books income |

Details fixed while building:
- `offer` refuses a price above a quarter of the largest `i64`. Ordinary Stellar accounts cannot hold more than an `i64`, so a larger debt could never be claimed.
- `sell` and `buy` name the price, so a signature made for one price cannot be used for another.
- `approve` and `withdraw` cannot pay this contract, since that would count as new income.
- `claim` and `reclaim` fail when there is nothing to move.
- A missing signature is refused by the network, not by a typed error. `withdraw` does not name its caller, so someone who is not the owner sees that refusal only if the account holds enough cash. Otherwise they see `InsufficientCash`.

Settling always does this, in order: `sync`; split `cash` evenly into both owners' `owed` (odd unit to the answerer); move `locked`; set the owner and lien; state Settled.

Views, no auth and no writes: `info() -> Info` (one flat record: every config field, state, buckets, `unbooked`, `payment_count`, `offerer`, `price`, `deadline`, `owner`, `backer`, `share_bps`, `cap`, `paid`), `owed(who) -> i128`, `pledge_of(who) -> Option<Pledge>`, `payment(id) -> Option<Payment>`.

## Why it works this way

- **Settlement never sends money out.** If it did, a seller could break their own trustline to make the buyout fail. Amounts are set aside and claimed separately.
- **Silence means sell.** The answerer gets the price. Anyone can trigger it, so an offer cannot stay open.
- **The backer is paid first from income that arrives here.** Nothing on-chain can force customers to keep paying this address, and the app must say so before a backer commits.

## Limits we state openly

- The token is trusted. If its issuer freezes the contract or claws money back, claims can fail.
- Only money held here is covered. Domains, code and outside accounts are not.
- **Silence sells at any price, even 1.** Someone who misses the whole window loses their half for whatever was offered. Partners should choose a long window. The site offers 3, 14 or 30 days, and 14 is the default.
- **Money paid in before the partner joins becomes joint when they join.** Until then the founder can take it back with `reclaim`.
- **Timing matters near the end.** Income that arrives just before settling is split, and income that arrives just after belongs to the buyer.
- **An offer pauses joint payments** until it ends, even if both owners would agree to one.
- **Two owners working together can cheat a backer** by sending future income somewhere else. A backer should know and trust the business.
- **The founder picks the token.** The partner should check it before joining.
- Not audited. Testnet only.

## Rules that must always hold

1. **Conservation:** `token.balance(self) >= cash + locked + pledged + owed`, with equality right after `sync`. Total paid in equals total paid out plus the balance.
2. **Two approvals:** while Active, no unit leaves without the consent of both owners.
3. **Fair price:** the seller's `owed` grows by exactly `price` for the sale, and the buyer and backer together pay exactly `price`.
4. **One ending:** every offer settles exactly once. At any moment, exactly one of {`sell`/`buy`, `expire`} is allowed by the clock.
5. **Clean exit:** after settling, the leaver can only receive what is `owed` to them.
6. **Backer bounds:** a lien never pays more than `cap`. An unused pledge can always be taken back in full after settling.
7. **No hostages:** no owner, backer or outsider can block another person's settlement or claim by breaking their own account.

Storage lifetime: extend the instance and any touched persistent entry on every state change, to the network maximum allowed.
