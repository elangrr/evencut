# EvenCut site

Next.js site and guided demo. The plan is in [`docs/WEB.md`](../docs/WEB.md). Everything runs in the build container through `./dev`, from the repository root.

```sh
DEV_DIR=web ./dev npm ci --ignore-scripts     # once
scripts/setup-testnet                         # once: sponsor, channels, test dollar, web/.env.local
DEV_PORT=3100 DEV_DIR=web ./dev npm run dev   # http://localhost:3100
```

| Check | Command |
|---|---|
| Types | `DEV_DIR=web ./dev npm run typecheck` |
| Tests | `DEV_DIR=web ./dev npm test` |
| 50 full demos on testnet | `scripts/demo-check` |
| The same, selling | `scripts/demo-check --path sell` |
| Real mode on testnet, with plain keys in place of Varial | `scripts/demo-check --real` |

Run `scripts/setup-testnet` again when the contract changes, or to top up the sponsor. Each demo locks about 6 XLM of the sponsor's money in account reserves.

## Where things are

| Path | What it does |
|---|---|
| `src/lib/evencut` | typed client for the contract, checked in `test/abi.test.ts` against the code on testnet |
| `src/lib/stellar/network.ts` | building, simulating, sending, waiting and retrying |
| `src/lib/demo` | the visitor's side of the demo, shared by the page and `scripts/demo-check` |
| `src/lib/server` | the server's side: sessions, the people it plays, the sponsor and the relay's rules |
| `src/app/demo` | the demo page |
| `src/app/new`, `src/app/a/[contract]` | real mode with the Varial wallet (formerly Freighter) |

The fonts in `src/fonts` are Gabarito and Atkinson Hyperlegible Next, both under the SIL Open Font License.
