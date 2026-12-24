# EvenCut contract

The rules are in [`docs/CONTRACT.md`](../../docs/CONTRACT.md). This page covers what a client needs on top of them.

## Info

`info()` returns one flat struct:

| Fields | Meaning |
|---|---|
| `founder`, `partner`, `token`, `answer_window` | fixed when the account is opened |
| `state` | a number: 0 Pending, 1 Active, 2 Offered, 3 Settled |
| `cash`, `locked`, `pledged`, `owed` | the money buckets |
| `unbooked` | income that has arrived and is booked by the next `sync` |
| `payment_count` | payments ever proposed; ids run from 0 to this number minus one |
| `offerer` (optional), `price`, `deadline` | the offer, kept as a record after settling; empty or 0 before it |
| `owner` (optional) | set once settled |
| `backer` (optional), `share_bps`, `cap`, `paid` | the lien; empty or 0 without one |

`Pledge` is `{ amount, share_bps, cap }`, `Terms` is `{ backer, amount, share_bps, cap }` and `Payment` is `{ proposer, to, amount }`.

## Errors

The codes and their meaning are in [`src/error.rs`](src/error.rs). A missing or wrong signature is refused by the network itself and has no code of ours.

## Events

One per state change, in [`src/events.rs`](src/events.rs).

## Files

| File | What it does |
|---|---|
| `src/lib.rs` | the public functions: who may call, when, and what happens |
| `src/account.rs` | the money buckets, `sync` and settling |
| `src/storage.rs` | what is stored, and for how long |
| `src/test/` | tests, see [`docs/TESTS.md`](../../docs/TESTS.md) |
