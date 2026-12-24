# Testnet record

Everything here ran on Stellar testnet on 2026-12-24 with stellar-cli 30.1.0. The test dollars have no value.

## Code

- Code hash: `813a787846655b708d7e9d9c51e160f8effbb461fad77cc8d70d2b6eea3f114b`
- Size: 25,963 bytes

`scripts/deploy-testnet` builds the contract, uploads it if needed and prints this hash. The code fetched back from testnet is byte for byte the same as the local build. When the script first ran, this exact code was already on testnet, so there is no upload transaction of ours to link.

## Buyout with a backer

- Account contract: [`CANZHIYC5L7EHHMXSS6Z554RF4KU4V2LQLZT3DI3WUJBJYTHWPGWDBHQ`](https://stellar.expert/explorer/testnet/contract/CANZHIYC5L7EHHMXSS6Z554RF4KU4V2LQLZT3DI3WUJBJYTHWPGWDBHQ)
- Test dollar contract: [`CD3W7XW2YEVGO7XN4KCYX7OJPCX23ODVAITH2MTOO7H67UGY525N27B7`](https://stellar.expert/explorer/testnet/contract/CD3W7XW2YEVGO7XN4KCYX7OJPCX23ODVAITH2MTOO7H67UGY525N27B7)

Ana offers 2,000 and Ben buys with Citra's help. The answer window is one hour.

| Step | Transaction |
|---|---|
| Create the test dollar's contract | [`50b57491…`](https://stellar.expert/explorer/testnet/tx/50b57491592d428a9355364b413a6622c2d64300d5677a879f4761e9331c1502) |
| Give Ana 5,000 | [`3c6e71be…`](https://stellar.expert/explorer/testnet/tx/3c6e71be150ebcb416f43f0b92ac7dd8fcd22a1de488242514eee91c45d55bbe) |
| Give Ben 5,000 | [`ac6c8f7d…`](https://stellar.expert/explorer/testnet/tx/ac6c8f7dd040451310b63ee79384fb07938290f3421b38acf75082c28ad41282) |
| Give Citra 5,000 | [`8bc07dd9…`](https://stellar.expert/explorer/testnet/tx/8bc07dd94bfb560ca22e2212ae45f9fd528f8ea7041ae8a629d21f7abeba85e7) |
| Give the customer 5,000 | [`75a80acf…`](https://stellar.expert/explorer/testnet/tx/75a80acf1ba51305f1563fe144230b33603d7f71bff25f4511b996225c476be2) |
| Ana opens the account | [`6f4762c2…`](https://stellar.expert/explorer/testnet/tx/6f4762c2bb6a81e814564af7dc8efabf428a779226cdf07651282298cf5486c4) |
| Ben joins | [`563bc24e…`](https://stellar.expert/explorer/testnet/tx/563bc24e2ae13993a83c40d7947d56e7380584ac14595016b7fecae850d0313a) |
| A customer pays 1,000 | [`1017b7ee…`](https://stellar.expert/explorer/testnet/tx/1017b7ee8ba27b25e5edb744fb5e3439e930ba19836080331b94fdc79bbddfbe) |
| Ana offers 2,000 | [`ba6d7e15…`](https://stellar.expert/explorer/testnet/tx/ba6d7e15a0afb28c29226799c27d121b3fa44168ce2347996abd6ce5572ffc11) |
| Citra pledges 1,500 for 20% of income, up to 1,800 | [`dce7d369…`](https://stellar.expert/explorer/testnet/tx/dce7d3693e45d290a2e62f66c5efbf20a7e78cd79ad631e847943eb39377ee3d) |
| Ben buys with 500 of his own and Citra's 1,500 | [`1d447243…`](https://stellar.expert/explorer/testnet/tx/1d447243b28af2ba3f007fed46d35d28fad089d5bf200ec5ba23c754cfb54172) |
| A customer pays 100 | [`2abe2f19…`](https://stellar.expert/explorer/testnet/tx/2abe2f1924e25db32df7cad26d7ebf895877aec6304b861a01da830b45f0029b) |
| Anyone books the income: 20 for Citra, 80 for Ben | [`4b79ee7e…`](https://stellar.expert/explorer/testnet/tx/4b79ee7e4b3c9052d8ab1db2a8cbdb976fe38d92eb7c350b5c5cda85d1403d2f) |
| Citra is paid 20 | [`5acd34e1…`](https://stellar.expert/explorer/testnet/tx/5acd34e1f13a452486801c2f8013c94899812b73d182e9f29bcd8c49afecd509) |
| Ana is paid 4,500: half of the 1,000, the price, and her own locked 2,000 | [`96629e8c…`](https://stellar.expert/explorer/testnet/tx/96629e8cf3c8abcf677530e954d4d33c1f2c3452d60908c51069d8dc6ba20ef0) |
| Ben is paid 500, his half of the 1,000 | [`957c4a3f…`](https://stellar.expert/explorer/testnet/tx/957c4a3f084a233d999d7c0dfc5d2ead971ce5711ea41a3d4542e0e697279824) |
| Ben withdraws 80 | [`69a24ef8…`](https://stellar.expert/explorer/testnet/tx/69a24ef824b3abadc0504e20fcba58a3589d2a6479fadd6cb16a49a9996db6ed) |

Right after the buyout Ana also tried to withdraw 1. The simulation refused it with error 9 (`InsufficientCash`), because the account held no joint money at that moment, so there is no transaction for it.

At the end the contract holds 0. Ana has 7,500, Ben 5,080 and Citra 3,520.

## Timeout

- Account contract: [`CCAXQDRRLK7KSIU7PYX6FPEHX5MU74ZFRHRQG62RHJQZZWROP2F5K4BR`](https://stellar.expert/explorer/testnet/contract/CCAXQDRRLK7KSIU7PYX6FPEHX5MU74ZFRHRQG62RHJQZZWROP2F5K4BR)
- Test dollar contract: [`CCMEG7IWC2BQDHGUGNJDSEFR75F6T2KAVJFPVDO3WNJW7ISA27YG6DXM`](https://stellar.expert/explorer/testnet/contract/CCMEG7IWC2BQDHGUGNJDSEFR75F6T2KAVJFPVDO3WNJW7ISA27YG6DXM)

Ana offers 2,000 and Ben does not answer. The answer window is 60 seconds, the shortest allowed.

| Step | Transaction |
|---|---|
| Create the test dollar's contract | [`f6960dfb…`](https://stellar.expert/explorer/testnet/tx/f6960dfb93583ac171fafb6ea557fa1e7df9b22fea753606527ef4d0152335ed) |
| Give Ana 5,000 | [`95f79032…`](https://stellar.expert/explorer/testnet/tx/95f79032aa1699ff6b051721f16c4dc38b9e7a79b72e8433e38dbaab354daa91) |
| Give Ben 5,000 | [`aa6c9541…`](https://stellar.expert/explorer/testnet/tx/aa6c95411e3d0bc506934b63a557da51775375416fab38fbfe685e806499baaa) |
| Give Citra 5,000 | [`b9a93023…`](https://stellar.expert/explorer/testnet/tx/b9a93023b4c94f64381945efe6a573570b43607d0a2827a0bf9e428f18b7ff9f) |
| Give the customer 5,000 | [`341ebb6b…`](https://stellar.expert/explorer/testnet/tx/341ebb6ba1f832c60b52da807c4c9250d501843bdefdeca74e053a0eb02bc00a) |
| Ana opens the account | [`944f1512…`](https://stellar.expert/explorer/testnet/tx/944f15123efa66a65f9bbb5da732fa3d8e540c36569c91586ada29e8e89e843a) |
| Ben joins | [`86136ca6…`](https://stellar.expert/explorer/testnet/tx/86136ca6fca9fd8a22c337bfc2fdeaca07c41539e805d204d284d636959dca2d) |
| A customer pays 1,000 | [`bdecf769…`](https://stellar.expert/explorer/testnet/tx/bdecf7697dedb48e034f01e674e7d84cffc53e356542f0fe8a1ca81a3c7fa278) |
| Ana offers 2,000 | [`57cd76bb…`](https://stellar.expert/explorer/testnet/tx/57cd76bb8f458ff7deda2e6d0669eb0117d46c9f508597211563cb8bf4a87eb5) |
| Ben tries to sell after the deadline. Refused on-chain with error 10, `OfferExpired` | [`37910988…`](https://stellar.expert/explorer/testnet/tx/37910988451f74bcb566f8baf80df68e54c235eed0011ec1cb2c5df8d648a7b5) |
| Anyone ends the offer after the deadline | [`644668a2…`](https://stellar.expert/explorer/testnet/tx/644668a2494995c99eca6ff3f34dac3202ba506cbe9f6004a7d88e4c939fe76f) |
| Ben is paid 2,500: half of the 1,000 and the price | [`337fd1be…`](https://stellar.expert/explorer/testnet/tx/337fd1bea50c15b1a8c200efbd14f55cd5e83c64796d7c043c30b6a72b7c2762) |
| Ana is paid 500, her half of the 1,000 | [`f366989e…`](https://stellar.expert/explorer/testnet/tx/f366989e88c085aa5d21b3eaf1906a59912d78c016d1cc84f3a400845f05dd88) |

Before the deadline, `expire` was refused in simulation with error 11 (`OfferStillOpen`), so there is no transaction for it.

At the end the contract holds 0. Ana has 3,500 and owns the account, and Ben has 7,500.
