// Reads everything the account page shows.
import { Contract, scValToNative } from "@stellar/stellar-sdk/base";
import { DemoError } from "../demo/visitor.ts";
import { codeHashOf } from "../stellar/code-hash.ts";
import { Network, PUBLIC_RPC_URL } from "../stellar/network.ts";
import type { Info, Payment, Pledge } from "./abi.ts";
import { EvenCut } from "./client.ts";

export type AccountState = {
  info: Info;
  symbol: string;
  payments: (Payment & { id: number })[];
  /** What concerns the connected person, if there is one. */
  mine: { address: string; owed: bigint; pledge: Pledge | null } | null;
};

const DECIMALS = 7;
/** Older open proposals than this stay on the ledger, but the page doesn't look for them. */
const MAX_PAYMENTS = 20;

export async function readAccount(contract: string, wasmHash: string, me: string | null): Promise<AccountState> {
  const network = new Network(PUBLIC_RPC_URL);
  if ((await codeHashOf(network, contract)) !== wasmHash) {
    throw new DemoError({ code: "wrong_contract", message: "There is no EvenCut account at this address." });
  }
  const account = new EvenCut(contract);
  const info = await account.info(network);
  const token = new Contract(info.token);
  const first = Math.max(0, info.payment_count - MAX_PAYMENTS);
  const ids = Array.from({ length: info.payment_count - first }, (_, index) => first + index);
  const [symbol, decimals, payments, owed, pledge] = await Promise.all([
    network.view(token.call("symbol")).then(scValToNative) as Promise<string>,
    network.view(token.call("decimals")).then(scValToNative) as Promise<number>,
    Promise.all(ids.map((id) => account.payment(network, id))),
    me ? account.owed(network, me) : 0n,
    me ? account.pledgeOf(network, me) : null,
  ]);
  if (decimals !== DECIMALS) {
    throw new DemoError({ code: "odd_currency", message: "This account holds a currency this page can't show correctly." });
  }
  return {
    info,
    symbol: symbol === "native" ? "XLM" : symbol,
    payments: payments.flatMap((payment, index) => (payment ? [{ ...payment, id: ids[index]! }] : [])),
    mine: me ? { address: me, owed, pledge } : null,
  };
}

export function readPledge(contract: string, backer: string): Promise<Pledge | null> {
  return new EvenCut(contract).pledgeOf(new Network(PUBLIC_RPC_URL), backer);
}

/** Signs one call with Freighter and waits for it. */
export async function actOn(
  contract: string,
  me: string,
  ...[method, args]: Parameters<EvenCut["call"]>
): Promise<void> {
  const { act } = await import("../stellar/wallet.ts");
  await act(new Network(PUBLIC_RPC_URL), me, new EvenCut(contract), method, args);
}
