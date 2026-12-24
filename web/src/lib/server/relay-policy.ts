// Which signed transactions the sponsor will pay for.
import { Address, Keypair, Transaction, TransactionBuilder } from "@stellar/stellar-sdk/base";
import { ACTIONS } from "../evencut/abi.ts";
import { PASSPHRASE } from "../stellar/network.ts";
import { Refusal } from "./reply.ts";

/** Most one call may cost the sponsor, in stroops (0.5 XLM). */
export const MAX_RESOURCE_FEE = 5_000_000n;

export type Approved = { tx: Transaction; contract: string; method: string };

const refuse = (code: string, message: string) => new Refusal(code, message, 403);

/**
 * Accepts a transaction only if it is one call, to one of our functions, on a
 * contract that runs our exact code, unchanged since its source signed it.
 *
 * `codeHashOf` returns the hash of the wasm a contract runs, or null.
 */
export async function approveRelay(
  envelope: unknown,
  wasmHash: string,
  codeHashOf: (contract: string) => Promise<string | null>,
): Promise<Approved> {
  const tx = parse(envelope);
  const [operation, ...others] = tx.operations;
  if (!operation || others.length > 0 || operation.type !== "invokeHostFunction") {
    throw refuse("not_a_call", "Only a single call to an EvenCut account can be sent here.");
  }
  if (operation.source && operation.source !== tx.source) {
    throw refuse("mixed_sources", "This transaction acts for more than one person.");
  }
  if (operation.func.type !== "hostFunctionTypeInvokeContract") {
    throw refuse("not_a_call", "Only a call to an EvenCut account can be sent here.");
  }
  const { contractAddress, functionName } = operation.func.invokeContract;
  const method = functionName.toString();
  if (!ACTIONS.has(method)) throw refuse("wrong_function", "That isn't an EvenCut action.");

  const envelopeXdr = tx.toEnvelope();
  const ext = envelopeXdr.type === "envelopeTypeTx" ? envelopeXdr.value.tx.ext : undefined;
  if (ext?.type !== "sorobanData") throw refuse("not_a_call", "The transaction isn't ready to send.");
  const fee = ext.value.resourceFee;
  if (fee < 0n || fee > MAX_RESOURCE_FEE) throw refuse("too_costly", "This would cost more than we cover.");
  if (!signedBySource(tx)) throw refuse("bad_signature", "The signature doesn't match the transaction.");

  // Last, because it is the only check that asks the network.
  const contract = Address.fromScAddress(contractAddress).toString();
  if (!contract.startsWith("C") || (await codeHashOf(contract)) !== wasmHash) {
    throw refuse("wrong_contract", "That isn't an EvenCut account.");
  }
  return { tx, contract, method };
}

function parse(envelope: unknown): Transaction {
  try {
    if (typeof envelope === "string") {
      const tx = TransactionBuilder.fromXdr(envelope, PASSPHRASE);
      if (tx instanceof Transaction) return tx;
    }
  } catch {
    // Falls through to the same refusal.
  }
  throw refuse("unreadable", "The server couldn't read that transaction.");
}

function signedBySource(tx: Transaction): boolean {
  try {
    const [only, ...others] = tx.signatures;
    if (!only || others.length > 0) return false;
    const source = Keypair.fromPublicKey(tx.source);
    // The hint isn't covered by the signature, but the network needs it to find the key.
    const hintMatches = Buffer.compare(only.hint.toBytes(), source.signatureHint()) === 0;
    return hintMatches && source.verify(tx.hash(), only.signature);
  } catch {
    return false;
  }
}
