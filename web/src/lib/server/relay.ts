import type { Keypair, Transaction } from "@stellar/stellar-sdk/base";
import { Api } from "@stellar/stellar-sdk/rpc";
import type { Network, Receipt } from "../stellar/network.ts";
import { payFees } from "./sponsor.ts";

/**
 * Pays for a signed transaction and waits for it.
 *
 * The same transaction always gets the same hash, so sending it again after a
 * lost reply returns the first result.
 */
export async function relay(network: Network, sponsor: Keypair, tx: Transaction): Promise<Receipt> {
  const paid = payFees(sponsor, tx);
  const hash = Buffer.from(paid.hash()).toString("hex");
  const earlier = await network.call(() => network.rpc.getTransaction(hash));
  if (earlier.status === Api.GetTransactionStatus.SUCCESS) return { hash, ledger: earlier.ledger };
  return network.submit(paid);
}
