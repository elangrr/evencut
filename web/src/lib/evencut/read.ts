// Reads everything the account page shows.
import { DemoError } from "../demo/visitor.ts";
import { codeHashOf } from "../stellar/code-hash.ts";
import { Network, PUBLIC_RPC_URL } from "../stellar/network.ts";
import type { Info, Payment, Pledge } from "./abi.ts";
import { EvenCut } from "./client.ts";
import { type Currency, readCurrencyOf } from "./currency.ts";

export type AccountState = {
  info: Info;
  currency: Currency;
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
  const first = Math.max(0, info.payment_count - MAX_PAYMENTS);
  const ids = Array.from({ length: info.payment_count - first }, (_, index) => first + index);
  const [{ decimals, ...currency }, payments, owed, pledge] = await Promise.all([
    readCurrencyOf(network, info.token),
    Promise.all(ids.map((id) => account.payment(network, id))),
    me ? account.owed(network, me) : 0n,
    me ? account.pledgeOf(network, me) : null,
  ]);
  if (decimals !== DECIMALS) {
    throw new DemoError({ code: "odd_currency", message: "This account holds a currency this page can't show correctly." });
  }
  return {
    info,
    currency,
    payments: payments.flatMap((payment, index) => (payment ? [{ ...payment, id: ids[index]! }] : [])),
    mine: me ? { address: me, owed, pledge } : null,
  };
}

export function readPledge(contract: string, backer: string): Promise<Pledge | null> {
  return new EvenCut(contract).pledgeOf(new Network(PUBLIC_RPC_URL), backer);
}
