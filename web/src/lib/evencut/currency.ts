// Which currency an account holds. The founder picks it, so nothing it says about itself is trusted.
import { Asset, Contract, scValToNative, StrKey } from "@stellar/stellar-sdk/base";
import { type Network, PASSPHRASE } from "../stellar/network.ts";

export type Currency =
  | { kind: "xlm"; symbol: "XLM" }
  | { kind: "asset"; symbol: string; issuer: string }
  /** Any other contract. It can call itself whatever it likes. */
  | { kind: "unknown"; symbol: string; contract: string };

/**
 * A Stellar asset's contract address follows from its code and issuer. So the
 * name is believed only if working the address out again gives the same one.
 */
export function identify(contract: string, name: string): Currency {
  if (contract === Asset.native().contractId(PASSPHRASE)) return { kind: "xlm", symbol: "XLM" };
  const [code = "", issuer = "", ...rest] = name.split(":");
  const plausible = rest.length === 0 && /^[A-Za-z0-9]{1,12}$/.test(code) && StrKey.isValidEd25519PublicKey(issuer);
  if (plausible && new Asset(code, issuer).contractId(PASSPHRASE) === contract) {
    return { kind: "asset", symbol: code, issuer };
  }
  return { kind: "unknown", symbol: "units", contract };
}

export async function readCurrencyOf(network: Network, contract: string): Promise<Currency & { decimals: number }> {
  const token = new Contract(contract);
  const [name, decimals] = await Promise.all([
    network.view(token.call("name")).then(scValToNative) as Promise<unknown>,
    network.view(token.call("decimals")).then(scValToNative) as Promise<unknown>,
  ]);
  return { ...identify(contract, String(name)), decimals: Number(decimals) };
}
