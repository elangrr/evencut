// Finds what already happened by reading the ledger's events, so a repeated step
// can return its first result.
import { type Asset, Address, nativeToScVal, scValToNative, type xdr } from "@stellar/stellar-sdk/base";
import type { Api } from "@stellar/stellar-sdk/rpc";
import type { Network } from "../stellar/network.ts";

const symbol = (name: string) => nativeToScVal(name, { type: "symbol" }).toXdr("base64");
const address = (who: string) => new Address(who).toScVal().toXdr("base64");

type Found = { hash: string; topics: unknown[]; data: unknown };

async function search(network: Network, since: number, filter: Api.EventFilter): Promise<Found[]> {
  const page = await network.call(() =>
    network.rpc.getEvents({ startLedger: since, filters: [{ type: "contract", ...filter }], limit: 100 }),
  );
  return page.events.map((event) => ({
    hash: event.txHash,
    topics: event.topic.map((topic: xdr.ScVal) => scValToNative(topic) as unknown),
    data: scValToNative(event.value) as unknown,
  }));
}

/** Everything the account's contract has recorded, oldest first. */
export function accountHistory(network: Network, since: number, contract: string): Promise<Found[]> {
  return search(network, since, { contractIds: [contract] });
}

export function named(history: Found[], name: string): Found | undefined {
  return history.find((event) => event.topics[0] === name);
}

/** Transactions that paid `from` to `to` in the test dollar, oldest first. */
export function payments(network: Network, since: number, token: string, from: string, to: string): Promise<Found[]> {
  const topics = [symbol("transfer"), address(from), address(to), "**"];
  return search(network, since, { contractIds: [token], topics: [topics] });
}

/** The transaction that first handed `to` test dollars. */
export async function firstGift(
  network: Network,
  since: number,
  asset: Asset,
  token: string,
  to: string,
): Promise<string | undefined> {
  const issuer = asset.getIssuer() ?? "";
  const topics = [
    [symbol("mint"), address(to), "**"],
    [symbol("transfer"), address(issuer), address(to), "**"],
  ];
  return (await search(network, since, { contractIds: [token], topics }))[0]?.hash;
}
