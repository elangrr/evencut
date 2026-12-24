// Prepares everything the site needs on testnet and writes web/.env.local.
// Safe to run again: it keeps what exists and tops up the sponsor.
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  type Account,
  Asset,
  Keypair,
  Operation,
  hash,
  type Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk/base";
import { channelKey, CHANNEL_COUNT } from "../src/lib/server/sponsor.ts";
import { Network, PASSPHRASE, PUBLIC_RPC_URL, sleep } from "../src/lib/stellar/network.ts";

const ENV_FILE = new URL("../.env.local", import.meta.url);
const TESTNET_NOTES = new URL("../../docs/TESTNET.md", import.meta.url);
const FRIENDBOT = "https://friendbot.stellar.org";
const TOKEN_CODE = "TESTUSD";
const XLM = 10_000_000n;
/** Below this the sponsor is topped up. One demo locks about 6 XLM. */
const WANTED_BALANCE = 40_000n * XLM;

/** Where scripts/setup-testnet leaves a fresh build, and where the code in use is kept for the tests. */
const [wasmPath = "node_modules/.cache/evencut/evencut.wasm"] = process.argv.slice(2);
const env = readEnv();
const network = new Network(env.RPC_URL || PUBLIC_RPC_URL);

const sponsor = env.SPONSOR_SECRET ? Keypair.fromSecret(env.SPONSOR_SECRET) : Keypair.random();
env.SPONSOR_SECRET = sponsor.secret();
env.DEMO_SECRET ||= randomBytes(32).toString("hex");
env.RPC_URL ||= PUBLIC_RPC_URL;
// Saved before anything is funded, so an interrupted run doesn't lose the key.
writeEnv();

await fundSponsor();
await openChannels();
env.DEMO_TOKEN = await issueTestDollar();
env.EVENCUT_WASM_HASH = await findOrUploadCode();
mkdirSync(dirname(wasmPath), { recursive: true });
writeFileSync(wasmPath, await network.rpc.getContractWasmByHash(env.EVENCUT_WASM_HASH, "hex"));
writeEnv();
console.log(`\nSponsor    ${sponsor.publicKey()}`);
console.log(`Channels   ${CHANNEL_COUNT}`);
console.log(`Test token ${env.DEMO_TOKEN}`);
console.log(`Code hash  ${env.EVENCUT_WASM_HASH}`);
console.log("Wrote web/.env.local");

async function exists(address: string): Promise<boolean> {
  return (await balanceOf(address)) !== null;
}

async function balanceOf(address: string): Promise<bigint | null> {
  const accountId = Keypair.fromPublicKey(address).xdrAccountId();
  const key = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId }));
  const { entries } = await network.call(() => network.rpc.getLedgerEntries(key));
  const entry = entries[0]?.val;
  return entry?.type === "account" ? entry.account.balance : null;
}

async function friendbot(address: string): Promise<void> {
  await network.call(async () => {
    const response = await fetch(`${FRIENDBOT}?addr=${address}`);
    if (!response.ok && !(await exists(address))) throw new Error(`friendbot said ${response.status}`);
  });
  while (!(await exists(address))) await sleep(1_000);
}

/** Friendbot gives each account 10,000 XLM once, so extra accounts are filled and merged. */
async function fundSponsor(): Promise<void> {
  if (!(await exists(sponsor.publicKey()))) await friendbot(sponsor.publicKey());
  while (((await balanceOf(sponsor.publicKey())) ?? 0n) < WANTED_BALANCE) {
    const helpers = Array.from({ length: 4 }, () => Keypair.random());
    await Promise.all(helpers.map((helper) => friendbot(helper.publicKey())));
    await send(
      (builder) => {
        for (const helper of helpers) {
          builder.addOperation(
            Operation.accountMerge({ destination: sponsor.publicKey(), source: helper.publicKey() }),
          );
        }
      },
      helpers,
    );
    console.log("Topped up the sponsor");
  }
}

async function openChannels(): Promise<void> {
  const keys = Array.from({ length: CHANNEL_COUNT }, (_, index) => channelKey(sponsor, index).publicKey());
  const present = await Promise.all(keys.map(exists));
  const missing = keys.filter((_, index) => !present[index]);
  if (missing.length === 0) return;
  await send((builder) => {
    for (const destination of missing) {
      builder.addOperation(Operation.createAccount({ destination, startingBalance: "2" }));
    }
  });
  console.log(`Opened ${missing.length} channel accounts`);
}

async function issueTestDollar(): Promise<string> {
  const asset = new Asset(TOKEN_CODE, sponsor.publicKey());
  if (!(await contractExists(asset.contractId(PASSPHRASE)))) {
    await sendCall(Operation.createStellarAssetContract({ asset }));
    console.log("Created the test dollar");
  }
  return asset.toString();
}

async function contractExists(contract: string): Promise<boolean> {
  try {
    await network.rpc.getContractInstance(contract);
    return true;
  } catch {
    return false;
  }
}

/** Uses the hash recorded in docs/TESTNET.md. If none is recorded, uploads the given build. */
async function findOrUploadCode(): Promise<string> {
  const notes = existsSync(TESTNET_NOTES) ? readFileSync(TESTNET_NOTES, "utf8") : "";
  const recorded = /Code hash: `([0-9a-f]{64})`/.exec(notes)?.[1];
  if (recorded) {
    if (await codeExists(recorded)) return recorded;
    throw new Error("the code hash in docs/TESTNET.md isn't on testnet");
  }
  if (!existsSync(wasmPath)) throw new Error("no code hash in docs/TESTNET.md and no wasm to upload");
  const wasm = readFileSync(wasmPath);
  const codeHash = Buffer.from(hash(wasm)).toString("hex");
  if (!(await codeExists(codeHash))) {
    await sendCall(Operation.uploadContractWasm({ wasm }));
    console.log("Uploaded the contract code");
  }
  return codeHash;
}

async function codeExists(codeHash: string): Promise<boolean> {
  const key = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: Buffer.from(codeHash, "hex") }));
  const { entries } = await network.call(() => network.rpc.getLedgerEntries(key));
  return entries.length > 0;
}

async function sendCall(operation: xdr.Operation): Promise<void> {
  await network.persist(async () => {
    const tx = await network.prepare(sponsor.publicKey(), operation);
    tx.sign(sponsor);
    await network.submit(tx);
  });
}

async function send(add: (builder: TransactionBuilder) => void, others: Keypair[] = []): Promise<void> {
  await network.persist(async () => {
    const [account, maxTime]: [Account, number] = await Promise.all([
      network.call(() => network.rpc.getAccount(sponsor.publicKey())),
      network.deadline(),
    ]);
    const builder = new TransactionBuilder(account, {
      fee: "10000",
      networkPassphrase: PASSPHRASE,
      timebounds: { minTime: 0, maxTime },
    });
    add(builder);
    const tx: Transaction = builder.build();
    tx.sign(sponsor, ...others);
    await network.submit(tx);
  });
}

function readEnv(): Record<string, string> {
  if (!existsSync(ENV_FILE)) return {};
  const lines = readFileSync(ENV_FILE, "utf8").matchAll(/^([A-Z_]+)=(.*)$/gm);
  return Object.fromEntries(Array.from(lines, ([, name, value]) => [name, value]));
}

function writeEnv(): void {
  const names = ["SPONSOR_SECRET", "DEMO_SECRET", "EVENCUT_WASM_HASH", "DEMO_TOKEN", "RPC_URL"];
  const lines = names.map((name) => `${name}=${env[name] ?? ""}`);
  writeFileSync(ENV_FILE, `${lines.join("\n")}\n`, { mode: 0o600 });
  chmodSync(ENV_FILE, 0o600);
}
