# Testnet record

Everything here ran on Stellar testnet on 2026-12-24 with stellar-cli 30.1.0. The test dollars have no value.

## Code

- Code hash: `cf292430ae4b152bc8d1348954259e3ef0abce3dc9de1f98864e844958405b4b`
- Size: 26,282 bytes
- Uploaded in [`7fc47b98…`](https://stellar.expert/explorer/testnet/tx/7fc47b98d8bb9aa0be388a20c2e8edc7df0c03601a7232d57447cb7e6b0ff5af). The code fetched back from testnet is byte for byte the same as the local build.

`scripts/deploy-testnet` builds the contract, uploads it if needed and prints this hash.

## Buyout with a backer

- Account contract: [`CBBOOR7P2EAC2A46YAYT34H4JLCHCI6X2ESF7HDRWTAADZVOU7Q7MH3Z`](https://stellar.expert/explorer/testnet/contract/CBBOOR7P2EAC2A46YAYT34H4JLCHCI6X2ESF7HDRWTAADZVOU7Q7MH3Z)
- Test dollar contract: [`CBZ5F4TW3DKR33VIREGXYB6LHNS6ZK5N6B5RLISWHQOWAQZTKIBXTCEC`](https://stellar.expert/explorer/testnet/contract/CBZ5F4TW3DKR33VIREGXYB6LHNS6ZK5N6B5RLISWHQOWAQZTKIBXTCEC)

Ana offers 2,000 and Ben buys with Citra's help. The answer window is one hour.

| Step | Transaction |
|---|---|
| Create the test dollar's contract | [`f0b7c1aa…`](https://stellar.expert/explorer/testnet/tx/f0b7c1aaface136e6f60666dcd95ce7122d2cb73637a3852cbd692c8fc53bb69) |
| Give Ana 5,000 | [`b2c38865…`](https://stellar.expert/explorer/testnet/tx/b2c38865f5c003e49bd16f2c97fc6cbb527ceea82c38762f74c6d93722cbc700) |
| Give Ben 5,000 | [`65da5124…`](https://stellar.expert/explorer/testnet/tx/65da5124f460ca0b8a1ae22e83007a5bfadecb6e333f68bdc04de8b9315736c5) |
| Give Citra 5,000 | [`841b380b…`](https://stellar.expert/explorer/testnet/tx/841b380b19089d30967af1cb005518e722b6f630f605d15d059b105e6b9bef27) |
| Give the customer 5,000 | [`accc75dd…`](https://stellar.expert/explorer/testnet/tx/accc75dd467217b88a2ae77489b662e5abc5fc0a007e30ba3b650532970df205) |
| Ana opens the account | [`d14e7de6…`](https://stellar.expert/explorer/testnet/tx/d14e7de677ee2df93a13ccea4771d91e3e3cf7edee79c43c1aba7b3eaab94640) |
| Ben joins | [`f25f1ecc…`](https://stellar.expert/explorer/testnet/tx/f25f1ecc16f9ef781430929647ce45d400d64aeb11598c2593f936784a4df49f) |
| A customer pays 1,000 | [`a42e5dd2…`](https://stellar.expert/explorer/testnet/tx/a42e5dd2450a1114271e9e3d0f73a136854cf05cc168d867c812201eb1d07c59) |
| Ana offers 2,000 | [`baa6f1ff…`](https://stellar.expert/explorer/testnet/tx/baa6f1ff0c658a75454151d5370953f03923e30ae46c89334dbc8e3a2ca9d7bf) |
| Citra pledges 1,500 for 20% of income, up to 1,800 | [`5cf7c8f3…`](https://stellar.expert/explorer/testnet/tx/5cf7c8f3a7970aeee80915978286d2ed891e3abf1a4f34d21ce14371e56a6ba2) |
| Ben buys at 2,000, with 500 of his own and Citra's 1,500 | [`0c9345e1…`](https://stellar.expert/explorer/testnet/tx/0c9345e1ae29473fdd4024394f41cceb2b5600712d8eac066069c3c180e00eee) |
| A customer pays 100 | [`fae6747f…`](https://stellar.expert/explorer/testnet/tx/fae6747f50f7cc4e82e225a1e3714f59155ad96fe899b3a843967a97cdc2c1ec) |
| Anyone books the income: 20 for Citra, 80 for Ben | [`4f7398cc…`](https://stellar.expert/explorer/testnet/tx/4f7398cc1f22b7521e4fea86ab28c6d6d07d30c4d8abce66ae0dc41f2e45222d) |
| Citra is paid 20 | [`744c3cd3…`](https://stellar.expert/explorer/testnet/tx/744c3cd333589e1ee459f2276be182c8911adf67b35a78e2fd732537bf671719) |
| Ana is paid 4,500: half of the 1,000, the price, and her own locked 2,000 | [`fd97c983…`](https://stellar.expert/explorer/testnet/tx/fd97c983f722499083b262f24e2076d6f85e51feb0d0147e09deaba78e39d019) |
| Ben is paid 500, his half of the 1,000 | [`cb1f2a66…`](https://stellar.expert/explorer/testnet/tx/cb1f2a665a0bd6136e8eeeff3b78317e9b592ed305a013d7a1f2445ef22fc636) |
| Ben withdraws 80 | [`8e93f442…`](https://stellar.expert/explorer/testnet/tx/8e93f442f743a19b0e5a4a415b0d4fc55cecdbd6d5c2bcd9b850403a5bd20d8e) |

Two calls were refused in simulation, so they have no transaction:
- Ben tried to buy at 1,999. Error 16, `TermsMismatch`.
- Ana tried to withdraw 1 right after the buyout. Error 9, `InsufficientCash`, because the account held no cash at that moment.

At the end the contract holds 0. Ana has 7,500, Ben 5,080 and Citra 3,520.

## Timeout

- Account contract: [`CBMPVNSHVU7IFZMKSVQ5GOD5XKTU27R6OPCU4MBCNRT2KPFEH7T6CGDJ`](https://stellar.expert/explorer/testnet/contract/CBMPVNSHVU7IFZMKSVQ5GOD5XKTU27R6OPCU4MBCNRT2KPFEH7T6CGDJ)
- Test dollar contract: [`CDBB7V7G7FDHS3BY62V7XATVRROVGM6RZJUXTLH3BROFD4RLCEJNVQ37`](https://stellar.expert/explorer/testnet/contract/CDBB7V7G7FDHS3BY62V7XATVRROVGM6RZJUXTLH3BROFD4RLCEJNVQ37)

Ana offers 2,000 and Ben does not answer. The answer window is one hour, the shortest allowed, and the deadline is 2026-12-24 04:59:49 UTC. After that, `scripts/finish-timeout` ended the offer and paid both people.

| Step | Transaction |
|---|---|
| Create the test dollar's contract | [`f5cc11e6…`](https://stellar.expert/explorer/testnet/tx/f5cc11e69a53461239d1feed2e836d233c427a28eafb094a52a33cf458a2d2c4) |
| Give Ana 5,000 | [`398bd45c…`](https://stellar.expert/explorer/testnet/tx/398bd45c1c42be26cf3c64cda3641f3baba270ce1630baa2f68f2d7bd6472e08) |
| Give Ben 5,000 | [`6ea082e1…`](https://stellar.expert/explorer/testnet/tx/6ea082e14fff1a3af54e73775eefcdba433328548aa4b0ed30b995f4a88c2ead) |
| Give the customer 5,000 | [`d610be67…`](https://stellar.expert/explorer/testnet/tx/d610be67b05a975a3ca4749a6394069adaf889c3d90b5fde31ca656687863557) |
| Ana opens the account | [`8cb6ae28…`](https://stellar.expert/explorer/testnet/tx/8cb6ae28839b0cffdce2bd965a35e5db33c2b4bdd6605c79b4bd2e4f82133aa2) |
| Ben joins | [`06d1d52b…`](https://stellar.expert/explorer/testnet/tx/06d1d52b1f3b309c5b86eb6b37a23d7c71a510dbabeb44c8dee8455e86600af2) |
| A customer pays 1,000 | [`2e6d983d…`](https://stellar.expert/explorer/testnet/tx/2e6d983dde56514f3a1944cc6c5f57e31efd35e3a9ffb1ed9adf15af3f63595d) |
| Ana offers 2,000 | [`c3b01e8a…`](https://stellar.expert/explorer/testnet/tx/c3b01e8aee629590f220e0ba1a554e5eaecb15a50993f9170287fdbdd952e78d) |
| Anyone ends the offer after the deadline, which counts as selling | [`5489934a…`](https://stellar.expert/explorer/testnet/tx/5489934a98c425a7e371352e869b40faaa97284ef93e8095486a38078c5b6736) |
| Ben is paid 2,500: the price and his half of the 1,000 | [`eb7287a0…`](https://stellar.expert/explorer/testnet/tx/eb7287a020c1705bbd6c60d7f3d2bfe96faad903589c0c80c2bb5165456df69c) |
| Ana is paid 500, her half of the 1,000. She owns the account | [`8613ec79…`](https://stellar.expert/explorer/testnet/tx/8613ec79e80d7a8c16d45c897e1a395048cb1984f25c2733f3364595b72f56de) |
