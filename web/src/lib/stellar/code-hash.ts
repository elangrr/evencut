import { Contract } from "@stellar/stellar-sdk/base";
import { type Network, sleep } from "./network.ts";

/** An account's code can't change, because the contract has no upgrade function. */
const known = new Map<string, string>();
const MAX_KNOWN = 5_000;

const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** The hash of the wasm a contract runs, in hex. Null if there is none, or it runs something else. */
export async function codeHashOf(network: Network, contract: string): Promise<string | null> {
  const cached = known.get(contract);
  if (cached) return cached;
  const key = new Contract(contract).getFootprint();
  // An account opened a moment ago may not have reached this RPC server yet.
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) {
      network.retries++;
      await sleep(1_000);
    }
    const { entries } = await network.call(() => network.rpc.getLedgerEntries(key));
    const data = entries[0]?.val;
    if (data?.type !== "contractData" || data.contractData.val.type !== "scvContractInstance") continue;
    const { executable } = data.contractData.val.instance;
    if (executable.type !== "contractExecutableWasm") return null;
    const hash = toHex(executable.wasmHash.toBytes());
    if (known.size >= MAX_KNOWN) known.clear();
    known.set(contract, hash);
    return hash;
  }
  return null;
}
