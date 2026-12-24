import { type Keypair, type Transaction, TransactionBuilder } from "@stellar/stellar-sdk/base";
import { type Network, type Operation, PASSPHRASE } from "./network.ts";

/** Somebody who can sign: a person with Freighter, or a plain key in scripts/real-check.ts. */
export type Signer = {
  address: string;
  /** Takes and returns a transaction as base64 text. */
  sign: (envelope: string) => Promise<string>;
};

export function keySigner(key: Keypair): Signer {
  return {
    address: key.publicKey(),
    async sign(envelope) {
      const tx = TransactionBuilder.fromXdr(envelope, PASSPHRASE);
      tx.sign(key);
      return tx.toXdr();
    },
  };
}

/** Builds a transaction from the signer's account and has them sign it. */
export async function signed(network: Network, signer: Signer, operation: Operation): Promise<Transaction> {
  const draft = await network.prepare(signer.address, operation, 3);
  const tx = TransactionBuilder.fromXdr(await signer.sign(draft.toXdr()), PASSPHRASE);
  if ("innerTransaction" in tx) throw new Error("the wallet returned another kind of transaction");
  return tx;
}
