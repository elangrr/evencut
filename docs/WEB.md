# EvenCut site

Next.js (App Router, TypeScript) in `web/`, hosted on Vercel at https://evencut.vercel.app. No database.

## Pages
- `/` what EvenCut is, in plain words, with one main button: play the demo.
- `/demo` the guided demo. The visitor is Ben.
- `/new` and `/a/[contract]` real mode with the Varial wallet (formerly Freighter): open an account, join, propose and approve payments, offer, pledge, answer, claim, withdraw. The account page follows the wallet selected in Varial. It is kept separate from the demo.

## The demo story
Nothing to install. Test dollars, clearly labelled as having no value.
1. Ana and Ben each own half of an online shop. Their account holds 1,000 test dollars.
2. Ana offers 2,000 for half, far below what Ben thinks it is worth. The cash is split, 500 each.
3. Ben can sell at 2,000 or buy Ana's half at 2,000. He has only 500.
4. Citra offers 1,500 for 20% of future income until she has received 1,800. Before Ben accepts, show the backer's risk note.
5. Ben buys. In one transaction the price is set aside for Ana, her access ends and Ben is the owner.
6. A customer pays 100. Citra's 20 is set aside first and Ben gets 80.
7. Ana tries to withdraw the 80. Show the network's real refusal. The payment comes first because an empty account would refuse her for lack of cash, not lack of access.

Ben can also choose to sell, and that path must end properly too. Every finished step links to `https://stellar.expert/explorer/testnet`. The visitor's part should take under 90 seconds, so prepare accounts in the background while they read.

## Keys and fees
- Ben's key is made in the browser and never leaves it.
- Ana's, Citra's and the customer's keys are derived on the server from `HMAC(DEMO_SECRET, session id + role)`, so nothing is stored.
- The contract address comes from the deployer and a salt made from the session id, so it can be recomputed.
- People's own transactions are fee-bumped by the sponsor. Account creation uses sponsored reserves so the demo doesn't rely on Friendbot.
- Sponsor work that needs its own sequence number uses a pool of channel accounts, with a retry on `tx_bad_seq`.

## Server routes
All return `{ ok: true, ... }` or `{ ok: false, code, message }` with a message a visitor can understand.
- `POST /api/demo/start` `{ ben }` → session token and the setup transaction for Ben to sign.
- `POST /api/demo/step` `{ session, step }` → runs one server-side step (`fund`, `open`, `offer`, `pledge`, `ana-withdraw`, `customer-pays`). Safe to repeat: a finished step returns its earlier result by reading the chain.
- `POST /api/relay` `{ xdr }` → fee-bumps a signed transaction. It accepts only calls to a contract running our exact code hash, and only our functions.
- Limit requests per visitor. Never log keys.

Environment variables: `SPONSOR_SECRET`, `DEMO_SECRET`, `EVENCUT_WASM_HASH`, `DEMO_TOKEN`, `RPC_URL`. List them in `.env.example` with no values.

## Words on the page
Plain, short and honest. Say "testnet", "not audited" and "only covers money in this account" where they matter. No invented quotes, customers or numbers.
