import { Asset, Keypair, StrKey } from "@stellar/stellar-sdk/base";
import { PASSPHRASE, PUBLIC_RPC_URL } from "../stellar/network.ts";

export type Config = {
  sponsor: Keypair;
  demoSecret: string;
  /** Code hash every account must run, in hex. */
  wasmHash: string;
  token: Asset;
  tokenContract: string;
  rpcUrl: string;
};

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Run scripts/setup-testnet.`);
  return value;
}

let cached: Config | undefined;

export function config(): Config {
  if (cached) return cached;
  const wasmHash = required("EVENCUT_WASM_HASH").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(wasmHash)) throw new Error("EVENCUT_WASM_HASH must be 64 hex digits.");
  const demoSecret = required("DEMO_SECRET");
  if (demoSecret.length < 32) throw new Error("DEMO_SECRET must be at least 32 characters.");
  const token = parseToken(required("DEMO_TOKEN"));
  cached = {
    sponsor: Keypair.fromSecret(required("SPONSOR_SECRET")),
    demoSecret,
    wasmHash,
    token,
    tokenContract: token.contractId(PASSPHRASE),
    rpcUrl: process.env.RPC_URL || PUBLIC_RPC_URL,
  };
  return cached;
}

/** The test dollar is given as CODE:ISSUER, because opening a balance needs both. */
export function parseToken(text: string): Asset {
  const [code, issuer] = text.split(":");
  if (!code || !issuer || !StrKey.isValidEd25519PublicKey(issuer)) {
    throw new Error("DEMO_TOKEN must look like CODE:ISSUER.");
  }
  return new Asset(code, issuer);
}
