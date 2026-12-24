// The sponsor pays every fee. Setup transactions borrow a sequence number from a
// pool of channel accounts, so visitors who start together don't collide.
import { createHmac, randomInt } from "node:crypto";
import { type FeeBumpTransaction, Keypair, type Transaction, TransactionBuilder } from "@stellar/stellar-sdk/base";
import { PASSPHRASE } from "../stellar/network.ts";

export const CHANNEL_COUNT = 24;
/** Most we offer per operation, in stroops. The network charges less unless it is busy. */
const MAX_INCLUSION_FEE = "20000";
const LEASE_MS = 20_000;

/** Channels are derived from the sponsor's key, so there is no list of secrets to keep. */
export function channelKey(sponsor: Keypair, index: number): Keypair {
  const seed = createHmac("sha256", sponsor.rawSecretKey()).update(`evencut channel ${index}`).digest();
  return Keypair.fromRawEd25519Seed(seed);
}

export function findChannel(sponsor: Keypair, address: string): Keypair | undefined {
  for (let index = 0; index < CHANNEL_COUNT; index++) {
    const key = channelKey(sponsor, index);
    if (key.publicKey() === address) return key;
  }
  return undefined;
}

const leasedUntil = new Map<number, number>();

/**
 * Picks a channel this server hasn't handed out in the last few seconds, if there
 * is one. Other copies of the server keep their own list, so two visitors can still
 * get the same channel. The one who loses is given another.
 */
export function leaseChannel(sponsor: Keypair, now = Date.now()): Keypair {
  const all = Array.from({ length: CHANNEL_COUNT }, (_, index) => index);
  const free = all.filter((index) => (leasedUntil.get(index) ?? 0) <= now);
  const pool = free.length > 0 ? free : all;
  const index = pool[randomInt(pool.length)] ?? 0;
  leasedUntil.set(index, now + LEASE_MS);
  return channelKey(sponsor, index);
}

export function payFees(sponsor: Keypair, inner: Transaction): FeeBumpTransaction {
  const outer = TransactionBuilder.buildFeeBumpTransaction(sponsor, MAX_INCLUSION_FEE, inner, PASSPHRASE);
  outer.sign(sponsor);
  return outer;
}
