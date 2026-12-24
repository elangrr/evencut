// Freighter, for people using their own testnet accounts. The demo never loads this.
import { getNetwork, isConnected, requestAccess, signTransaction } from "@stellar/freighter-api";
import { type Transaction, TransactionBuilder } from "@stellar/stellar-sdk/base";
import type { ErrorReply, RelayReply } from "../demo/story.ts";
import { DemoError } from "../demo/visitor.ts";
import type { EvenCut } from "../evencut/client.ts";
import type { Args, Method } from "../evencut/abi.ts";
import { type Network, type Operation, PASSPHRASE } from "./network.ts";

const problem = (code: string, message: string) => new DemoError({ code, message });

/** Asks Freighter for the person's address, and checks that it is on testnet. */
export async function connect(): Promise<string> {
  if (!(await isConnected()).isConnected) {
    throw problem("no_wallet", "Freighter isn't installed in this browser. Get it at freighter.app, then reload.");
  }
  const access = await requestAccess();
  if (access.error || !access.address) throw problem("declined", "Freighter didn't share your address.");
  if ((await getNetwork()).networkPassphrase !== PASSPHRASE) {
    throw problem("wrong_network", "Freighter is on another network. Switch it to Test Net and try again.");
  }
  return access.address;
}

/** Builds a transaction from `address` and has Freighter sign it. */
export async function signed(network: Network, address: string, operation: Operation): Promise<Transaction> {
  const draft = await network.prepare(address, operation, 2);
  const reply = await signTransaction(draft.toXdr(), { networkPassphrase: PASSPHRASE, address });
  if (reply.error || !reply.signedTxXdr) throw problem("declined", "You didn't sign, so nothing was sent.");
  if (reply.signerAddress !== address) {
    throw problem("wrong_account", "Freighter signed with another account. Reload the page to switch to it.");
  }
  const tx = TransactionBuilder.fromXdr(reply.signedTxXdr, PASSPHRASE);
  if ("innerTransaction" in tx) throw problem("wrong_signature", "Freighter returned something unexpected.");
  return tx;
}

/** Signs one call to an account and has the site pay the fee. */
export async function act<M extends Method>(
  network: Network,
  address: string,
  account: EvenCut,
  method: M,
  args: Args<M>,
): Promise<void> {
  const tx = await signed(network, address, account.call(method, args));
  const response = await fetch("/api/relay", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ xdr: tx.toXdr() }),
  });
  const reply = (await response.json()) as RelayReply | ErrorReply;
  if (!reply.ok) throw new DemoError(reply);
}
