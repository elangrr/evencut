import {
  Account, Asset, Contract, Keypair, Networks, Operation, SorobanDataBuilder, StrKey,
  type Transaction, TransactionBuilder, type xdr,
} from "@stellar/stellar-sdk/base";
import { describe, expect, test, vi } from "vitest";
import { type Args, encodeArgs, type Method, signatures } from "@/lib/evencut/abi.ts";
import { EvenCut } from "@/lib/evencut/client.ts";
import { approveRelay, MAX_RESOURCE_FEE } from "@/lib/server/relay-policy.ts";
import { payFees } from "@/lib/server/sponsor.ts";

const ben = Keypair.random();
const mallory = Keypair.random();
const sponsor = Keypair.random();
const OURS = "a".repeat(64);
const ACCOUNT = StrKey.encodeContract(new Uint8Array(32).fill(1));
const OTHER = StrKey.encodeContract(new Uint8Array(32).fill(2));

/** Local stub of the network's answer to "what code does this contract run?". */
const stubCodeHashOf = vi.fn(async (contract: string) => (contract === ACCOUNT ? OURS : "b".repeat(64)));

type Options = { signers?: Keypair[]; fee?: bigint; passphrase?: string; soroban?: boolean };

function build(operations: xdr.Operation[], options: Options = {}): Transaction {
  const { signers = [ben], fee = 100_000n, passphrase = Networks.TESTNET, soroban = true } = options;
  const builder = new TransactionBuilder(new Account(ben.publicKey(), "7"), {
    fee: "100",
    networkPassphrase: passphrase,
    ...(soroban ? { sorobanData: new SorobanDataBuilder().setResourceFee(fee.toString()).build() } : {}),
  });
  for (const operation of operations) builder.addOperation(operation);
  const tx = builder.setTimeout(60).build();
  tx.sign(...signers);
  return tx;
}

const join = (contract = ACCOUNT) => new EvenCut(contract).call("join", {});
const check = (tx: { toXdr(): string } | string) =>
  approveRelay(typeof tx === "string" ? tx : tx.toXdr(), OURS, stubCodeHashOf);
const refusal = (code: string) => expect.objectContaining({ name: "Refusal", code });

describe("accepts", () => {
  test("a call to one of our functions, signed by its source", async () => {
    await expect(check(build([join()]))).resolves.toMatchObject({ contract: ACCOUNT, method: "join" });
  });
});

describe("refuses the wrong contract", () => {
  test("a contract running other code", async () => {
    await expect(check(build([join(OTHER)]))).rejects.toEqual(refusal("wrong_contract"));
  });
  test("a contract that doesn't exist, or a token without wasm", async () => {
    await expect(approveRelay(build([join()]).toXdr(), OURS, async () => null)).rejects.toEqual(
      refusal("wrong_contract"),
    );
  });
});

describe("refuses the wrong function", () => {
  const views = ["info", "owed", "pledge_of", "payment", "__constructor"] as const;
  test.each([...views, "transfer", "Join", "join ", "", "upgrade"])("%j", async (name) => {
    const args = name in signatures ? sampleArgs(name as Method) : [];
    // The SDK won't build a call with some of these names, which is a refusal too.
    let tx: Transaction;
    try {
      tx = build([new Contract(ACCOUNT).call(name, ...args)]);
    } catch {
      return;
    }
    stubCodeHashOf.mockClear();
    await expect(check(tx)).rejects.toEqual(refusal("wrong_function"));
    expect(stubCodeHashOf).not.toHaveBeenCalled();
  });
});

describe("refuses anything that isn't one contract call", () => {
  const payment = Operation.payment({ destination: mallory.publicKey(), asset: Asset.native(), amount: "1" });
  test("a payment", async () => {
    await expect(check(build([payment], { soroban: false }))).rejects.toEqual(refusal("not_a_call"));
  });
  test("creating a contract", async () => {
    const create = Operation.createStellarAssetContract({ asset: new Asset("X", ben.publicKey()) });
    await expect(check(build([create]))).rejects.toEqual(refusal("not_a_call"));
  });
  test("uploading code", async () => {
    const upload = Operation.uploadContractWasm({ wasm: new Uint8Array([0, 97, 115, 109]) });
    await expect(check(build([upload]))).rejects.toEqual(refusal("not_a_call"));
  });
  test("a call that was never simulated", async () => {
    await expect(check(build([join()], { soroban: false }))).rejects.toEqual(refusal("not_a_call"));
  });
  test("a call made for someone else", async () => {
    const call = Operation.invokeContractFunction({
      contract: ACCOUNT, function: "join", args: [], source: mallory.publicKey(),
    });
    await expect(check(build([call], { signers: [ben] }))).rejects.toEqual(refusal("mixed_sources"));
  });
  test("a transaction already wrapped by a fee payer", async () => {
    await expect(check(payFees(sponsor, build([join()])))).rejects.toEqual(refusal("unreadable"));
  });
  test.each(["", "not xdr", "AAAA", 7, null, undefined, {}])("junk: %j", async (junk) => {
    await expect(approveRelay(junk, OURS, stubCodeHashOf)).rejects.toEqual(refusal("unreadable"));
  });
});

describe("refuses altered transactions", () => {
  /** Puts Ben's signature from one transaction onto another. */
  function graft(signed: Transaction, onto: Transaction): Transaction {
    for (const signature of signed.signatures) onto.addDecoratedSignature(signature);
    return onto;
  }
  const claimFor = (who: string) => new EvenCut(ACCOUNT).call("claim", { who });

  test("changed arguments", async () => {
    const altered = build([claimFor(mallory.publicKey())], { signers: [] });
    await expect(check(graft(build([claimFor(ben.publicKey())]), altered))).rejects.toEqual(refusal("bad_signature"));
  });
  test("a changed function", async () => {
    const altered = build([new EvenCut(ACCOUNT).call("sell", { price: 5n })], { signers: [] });
    await expect(check(graft(build([join()]), altered))).rejects.toEqual(refusal("bad_signature"));
  });
  test("another price than the one signed", async () => {
    const sellAt = (price: bigint) => new EvenCut(ACCOUNT).call("sell", { price });
    const altered = build([sellAt(1n)], { signers: [] });
    await expect(check(graft(build([sellAt(2_000n)]), altered))).rejects.toEqual(refusal("bad_signature"));
  });
  test("a changed fee", async () => {
    const altered = build([join()], { signers: [], fee: 100_001n });
    await expect(check(graft(build([join()]), altered))).rejects.toEqual(refusal("bad_signature"));
  });
  test("any flipped byte", async () => {
    const good = Buffer.from(build([join()]).toXdr(), "base64");
    for (let index = 0; index < good.length; index++) {
      const bad = Buffer.from(good);
      bad[index]! ^= 1;
      await expect(check(bad.toString("base64")), `byte ${index}`).rejects.toMatchObject({ name: "Refusal" });
    }
  });
  test("signed by someone else, by nobody, twice, or for another network", async () => {
    for (const signers of [[mallory], [], [ben, ben], [ben, mallory]]) {
      await expect(check(build([join()], { signers }))).rejects.toEqual(refusal("bad_signature"));
    }
    const mainnet = build([join()], { passphrase: Networks.PUBLIC });
    await expect(check(mainnet)).rejects.toEqual(refusal("bad_signature"));
  });
});

test("refuses a call that would cost the sponsor too much", async () => {
  await expect(check(build([join()], { fee: MAX_RESOURCE_FEE }))).resolves.toBeTruthy();
  await expect(check(build([join()], { fee: MAX_RESOURCE_FEE + 1n }))).rejects.toEqual(refusal("too_costly"));
});

function sampleArgs(method: Method): xdr.ScVal[] {
  const sample = { address: ben.publicKey(), i128: 1n, u32: 1, u64: 1n } as Record<string, unknown>;
  const args = Object.entries(signatures[method]).map(([name, type]) => [name, sample[type]]);
  return encodeArgs(method, Object.fromEntries(args) as Args<typeof method>);
}
