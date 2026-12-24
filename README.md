# EvenCut

EvenCut is a shared account on Stellar for two 50/50 business partners. If they fall out, one names a price for the other's half. The other must sell at that price, or buy at the same price, like two kids with a cake: one cuts, one chooses. A backer can help the partner who has less cash.

**[Play the demo](LIVE_URL/demo)** · **[See a finished buyout on the explorer](https://stellar.expert/explorer/testnet/tx/{{BUYOUT_TX}})**

EvenCut runs on Stellar's test network only, with test money. It has not been audited, and it covers only the money in the account.

## How it works

1. **Share.** Customers pay into one account. A payment goes out only when one partner proposes it and the other approves.
2. **Name a price.** A partner who wants to part offers a price for the other's half and locks up that much money. The cash already in the account is split evenly.
3. **Choose.** The other partner sells at that price or buys at that price. Silence until the deadline counts as selling.
4. **Get help.** A buyer who is short can use a backer. The backer gets a share of later income that arrives in the account, paid first, up to an agreed limit.
5. **Settle.** One transaction names the owner, ends the other partner's access and sets aside what each person is owed.

This "shotgun clause" is an old legal idea. Its known flaw is that it favours the richer partner, who can name a low price when the other can't afford to buy. The backer is there to fix that. [Pacta](https://ethglobal.com/showcase/pacta-9oobb) (2024) put a shotgun clause on Ethereum. EvenCut uses it on a shared account, splits the cash first and lets a backer be paid from later income.

## Why Stellar

- **Nobody has to go first.** After a falling-out, neither partner wants to pay before getting control, or give up control before being paid. Here both happen in one transaction, and no lawyer, bank or friend has to hold the money.
- The partnership's contract has its own address. Anyone can pay into it with an ordinary token transfer.
- The network checks who signed. After a buyout, the leaving partner's signature no longer opens the account.
- A sponsor can pay fees and account reserves, so a demo visitor installs nothing and needs no XLM.
- The demo's test dollar is a standard Stellar asset.

## What was hard

**A seller could block a buyout.** To receive a Stellar asset, an account needs a trustline (its permission to hold that asset). If settling sent money out, a seller could remove their trustline and make it fail. So settlement never sends money out. It records what each person is owed, and they claim it later.

**A backer could promise money and then pull it.** A pledge is firm until the offer ends, so the buyer can rely on it. The buyer's `buy` call must also repeat the pledge's terms exactly, so they cannot change under the buyer. An unused pledge can be taken back after settling.

**A signature could be used for the wrong price.** `sell` and `buy` name the price, so a signature made for one price cannot be used for another.

Rules: [docs/CONTRACT.md](docs/CONTRACT.md). Contract code hash: `{{WASM_HASH}}`.

## How it was tested

- {{TEST_COUNT}} contract tests, including rule tests and attempts to cheat.
- At least 1,000,000 random actions, checked against a simple separate model after every action.
- {{WEB_TEST_COUNT}} tests for the site.
- Testnet runs of a [buyout](https://stellar.expert/explorer/testnet/tx/{{BUYOUT_TX}}) and a [timeout](https://stellar.expert/explorer/testnet/tx/{{TIMEOUT_TX}}).

See [docs/TESTS.md](docs/TESTS.md) and [docs/TESTNET.md](docs/TESTNET.md).

## Known limits

- Domains, code and outside accounts are not covered.
- Silence sells at any price, even 1. Pick a long answer window.
- A backer can lose money. Nothing on-chain makes customers keep paying into this account. Two owners working together can send income elsewhere.
- The token is trusted. If its issuer freezes the contract or claws money back, claims can fail.
- Timing matters: income before settling is split, later income goes to the new owner and any backer.

## Run it

You need Docker. From the repository root:

```sh
docker build -t evencut-dev tools/docker
scripts/test-all
DEV_DIR=web ./dev npm ci --ignore-scripts
scripts/setup-testnet
DEV_PORT=3100 DEV_DIR=web ./dev npm run dev   # http://localhost:3100
DEV_DIR=web ./dev npm test
```

More in [web/README.md](web/README.md).

## Folders

`contracts/evencut` (contract and tests), `web` (site and demo), `scripts`, `docs`, `tools/docker` (build container).
