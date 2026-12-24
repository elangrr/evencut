<img src="docs/images/logo.png" width="96" alt="EvenCut logo: a cake cut down the middle, half on yellow and half on green">

# EvenCut

A shared account for two people who own a business half and half, with a fair way to split up already built in.

If they fall out, one partner names a price for half. The other must sell at that price or buy at it. It works like two kids sharing a cake: one cuts, the other picks.

[Play the demo](https://evencut.vercel.app/demo) (about a minute, nothing to install)

[Watch the video](https://www.youtube.com/watch?v=T4qLCdwgkzM) (a minute and a half)

[![The end of the demo. Ben owns the shop, Citra gets 20 of a customer's 100, and Ana's attempt to take money is refused.](docs/images/demo.png)](https://www.youtube.com/watch?v=T4qLCdwgkzM)

EvenCut runs on Stellar's test network with test money. It has not been audited.

## How it works

1. Customers pay into one shared account. Money leaves only when both partners agree.
2. A partner who wants to split names a price for half and locks up that much money. The cash already in the account is split evenly.
3. The other partner sells their half at that price, or buys the other half for the same price. No answer before the deadline counts as selling.
4. One transaction finishes the deal. It sets the new owner, ends the old owner's access and sets aside what each person is owed.

If Ana's price is too low, Ben can buy her out cheaply. If it is too high, she overpays for his half. A fair price is the safest one for her to name.

## When one partner has less money

A richer partner could name a low price, knowing the other can't afford to buy. EvenCut lets the poorer partner bring in a backer who puts in the missing money. The backer is paid first from what the account receives later, up to a limit agreed before the deal.

## Why it uses Stellar

After a fight, nobody wants to pay before getting control, or give up control before being paid. On Stellar both happen in one transaction, so nobody goes first and nobody else has to hold the money.

Once the deal is done, the network refuses the old owner. The demo ends with Ana trying to take money and being turned away, and you can [open a finished buyout](https://stellar.expert/explorer/testnet/tx/0c9345e1ae29473fdd4024394f41cceb2b5600712d8eac066069c3c180e00eee) to check it yourself.

The site pays the network fees, so demo visitors don't need a wallet or any coins.

## Problems solved along the way

A seller could have blocked the deal. On Stellar, an account has to opt in before it can receive a currency. If finishing the deal sent money out, a seller could opt out and make it fail. So the deal only records what each person is owed, and they collect it afterwards.

A backer could have promised money and then pulled it back. Now the money stays locked until the offer ends. The buyer also confirms the backer's exact terms when buying, so the terms can't change at the last second.

A signature given for one price could have been used for another. Selling and buying now include the price in what gets signed.

## Testing

- 48 tests on the contract. Some of them try to cheat it.
- At least 1,000,000 random actions, compared with a simpler copy of the rules after each one. No money rule was broken.
- 59 tests on the website.
- 100 full runs of the live demo, 50 buying and 50 selling. None failed. Buying took about 45 seconds and selling about 30.
- A security review by a separate AI model, which was told to steal or freeze the money. What it found was fixed or is listed as a limit. This was not a professional audit.
- [An offer nobody answered](https://stellar.expert/explorer/testnet/tx/5489934a98c425a7e371352e869b40faaa97284ef93e8095486a38078c5b6736) on the test network, which ended as a sale after the deadline.

Details are in [docs/TESTS.md](docs/TESTS.md) and [docs/TESTNET.md](docs/TESTNET.md).

## Limits

- EvenCut covers only the money in the account. A website, code or a bank account needs its own agreement.
- If you don't answer an offer in time, you have sold at whatever price was named, even 1. Choose a long time to answer.
- A backer can lose money. Nothing makes customers keep paying into this account, and two owners working together could send the income somewhere else.
- You have to trust whoever issues the currency. If they freeze it or take it back, people may not be able to collect their money.
- Money that arrives before the deal is finished is split. Money that arrives later belongs to the new owner and any backer.

## Earlier work

Lawyers already use this idea in partnership agreements, where it is called a shotgun clause. [Pacta](https://ethglobal.com/showcase/pacta-9oobb) put one on Ethereum in 2024. EvenCut uses it on a shared account, splits the cash first and lets a backer be paid from later income.

## Run it yourself

You need Docker. From the main folder:

```sh
docker build -t evencut-dev tools/docker
scripts/test-all
DEV_DIR=web ./dev npm ci --ignore-scripts
scripts/setup-testnet
DEV_PORT=3100 DEV_DIR=web ./dev npm run dev   # http://localhost:3100
DEV_DIR=web ./dev npm test
```

There is more in [web/README.md](web/README.md).

## What's in each folder

- `contracts/evencut`: the contract, written in Rust, and its tests
- `web`: the website and the demo
- `scripts`: setup and checks
- `docs`: the [full rules](docs/CONTRACT.md) and test records
- `tools/docker`: the build setup

Contract code hash: `cf292430ae4b152bc8d1348954259e3ef0abce3dc9de1f98864e844958405b4b`

## Licence

The code is under the [MIT licence](LICENSE). The two fonts in `web/src/fonts` are under the SIL Open Font License, included there.
