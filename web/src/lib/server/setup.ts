// The transaction that creates everyone in the story.
import { type Account, type Asset, Operation, type Transaction, TransactionBuilder } from "@stellar/stellar-sdk/base";
import { STORY, type People } from "../demo/story.ts";
import { money } from "../money.ts";
import { PASSPHRASE } from "../stellar/network.ts";

const plain = (amount: bigint) => money(amount).replaceAll(",", "");

/**
 * Creates four accounts whose reserves the sponsor covers, and hands out test dollars.
 *
 * The sponsor issues the test dollar, so paying it out is what creates it. Ben
 * gets none: his money comes from the shop.
 */
export function buildSetup(
  channel: Account,
  sponsor: string,
  token: Asset,
  people: People,
  maxTime: number,
): Transaction {
  const builder = new TransactionBuilder(channel, {
    fee: "100",
    networkPassphrase: PASSPHRASE,
    timebounds: { minTime: 0, maxTime },
  });
  for (const person of [people.ana, people.ben, people.citra, people.customer]) {
    builder
      .addOperation(Operation.beginSponsoringFutureReserves({ sponsoredId: person, source: sponsor }))
      .addOperation(Operation.createAccount({ destination: person, startingBalance: "0", source: sponsor }))
      .addOperation(Operation.changeTrust({ asset: token, source: person }))
      .addOperation(Operation.endSponsoringFutureReserves({ source: person }));
  }
  const gifts: [string, bigint][] = [
    [people.ana, STORY.price],
    [people.citra, STORY.backing.amount],
    [people.customer, STORY.savings + STORY.sale],
  ];
  for (const [destination, amount] of gifts) {
    builder.addOperation(Operation.payment({ destination, asset: token, amount: plain(amount), source: sponsor }));
  }
  return builder.build();
}
