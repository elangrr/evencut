import { type Asset, Keypair, xdr } from "@stellar/stellar-sdk/base";
import type { Network } from "./network.ts";

/** How much of `asset` each account holds, in the order given. Zero if it holds none. */
export async function balances(network: Network, asset: Asset, accounts: string[]): Promise<bigint[]> {
  const ids = accounts.map((account) => Keypair.fromPublicKey(account).xdrAccountId());
  const keys = ids.map((accountId) =>
    xdr.LedgerKey.trustline(new xdr.LedgerKeyTrustLine({ accountId, asset: asset.toTrustLineXdrObject() })),
  );
  const { entries } = await network.call(() => network.rpc.getLedgerEntries(...keys));
  // The network leaves out missing entries, so match by key and not by position.
  const found = new Map(
    entries.map(({ key, val }) => [key.toXdr("base64"), val.type === "trustline" ? val.trustLine.balance : 0n]),
  );
  return keys.map((key) => found.get(key.toXdr("base64")) ?? 0n);
}
