# EvenCut submission

## Tagline

One cuts, the other chooses: a fair exit for partners.

## Summary (50 words)

EvenCut is a shared Stellar account for two 50/50 business partners. If they fall out, one names a price and the other sells or buys at it. A backer can fund the partner with less cash. It runs on testnet, is not audited and covers only money in the account.

## Description (250 words)

Two people own a business half and half, and they stop agreeing. Neither wants to pay before getting control, or give up control before being paid. EvenCut is a shared account on Stellar with a way out agreed in advance, where both happen in one transaction.

Customers pay into the account, and a payment leaves only when both partners agree. To part, one partner names a price for half and locks up that much money. The cash in the account is split evenly. The other partner sells at that price or buys at that price. A price set too low invites a buyout, so the person naming it has a reason to be fair. Silence until the deadline counts as selling.

This kind of deal usually favours the richer partner, who can name a low price when the other can't afford to buy. So EvenCut lets the poorer partner bring in a backer, who is paid first from later income that arrives in the account, up to an agreed limit.

The shotgun clause is an old legal idea, and Pacta (https://ethglobal.com/showcase/pacta-9oobb, 2024) put one on Ethereum. EvenCut adds a shared account, a cash split first and a backer paid from later income.

The demo needs nothing installed. You play Ben, who gets a low offer he can't afford to turn around, and you can open every finished transaction on the explorer.

Limits: testnet only, not audited. It covers only money in the account. A backer can lose money, because customers can pay elsewhere. The token's issuer is trusted.

[REAL QUOTE NEEDED]

## Stellar features used

- Soroban smart contract, one per partnership, with its own address
- Contract creation from a shared code hash, with a constructor
- `require_auth` to check who signed
- Stellar Asset Contract and the token interface for the test dollar
- Trustlines
- Contract events
- Storage lifetime extension
- Transaction simulation through Stellar RPC
- Fee-bump transactions, so a sponsor pays fees
- Sponsored reserves, so demo accounts need no XLM
- Channel accounts, so visitors who start together don't collide
- Freighter wallet for real mode

## Links

- Live demo: LIVE_URL/demo
- Site: LIVE_URL
- Code: [REPO LINK NEEDED]
- Video: [VIDEO LINK NEEDED]
- Finished buyout: https://stellar.expert/explorer/testnet/tx/{{BUYOUT_TX}}
- Timed-out offer: https://stellar.expert/explorer/testnet/tx/{{TIMEOUT_TX}}
- Contract code hash: `{{WASM_HASH}}`
