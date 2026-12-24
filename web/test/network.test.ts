// How sending copes when two transactions want the same sequence number. Several
// copies of the site can run at once, so two visitors can be handed the same channel.
import { Account, Keypair, Operation, type Transaction, TransactionBuilder, xdr } from "@stellar/stellar-sdk/base";
import { Api } from "@stellar/stellar-sdk/rpc";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { payFees } from "@/lib/server/sponsor.ts";
import { Network, PASSPHRASE } from "@/lib/stellar/network.ts";

const channel = Keypair.random();
const sponsor = Keypair.random();
const HASH = "ab".repeat(32);
const { NOT_FOUND, SUCCESS } = Api.GetTransactionStatus;

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A transaction with sequence number 8, whose fee the sponsor pays. */
function payment() {
  const tx: Transaction = new TransactionBuilder(new Account(channel.publicKey(), "7"), {
    fee: "100", networkPassphrase: PASSPHRASE, timebounds: { minTime: 0, maxTime: 2_000 },
  })
    .addOperation(Operation.bumpSequence({ bumpTo: "0" }))
    .build();
  tx.sign(channel);
  return payFees(sponsor, tx);
}

/** A network that answers with the given sequence number, ledgers and transaction status. */
function stub(answers: {
  send?: object;
  account?: { sequence: bigint; ledger: number };
  transaction?: { status: Api.GetTransactionStatus; ledger: number };
}) {
  const network = new Network("https://stub.invalid");
  const { send = { status: "PENDING" }, account, transaction } = answers;
  vi.spyOn(network.rpc, "sendTransaction").mockResolvedValue({ hash: HASH, latestLedgerCloseTime: 1_000, ...send } as never);
  vi.spyOn(network.rpc, "getLedgerEntries").mockImplementation(async () => ({
    latestLedger: account?.ledger ?? 100,
    entries: [{ val: { type: "account", account: { seqNum: account?.sequence ?? 7n } } }],
  }) as never);
  const lookup = vi.spyOn(network.rpc, "getTransaction").mockImplementation(async () => ({
    status: transaction?.status ?? NOT_FOUND, ledger: 100, latestLedger: transaction?.ledger ?? 100, latestLedgerCloseTime: 1_000,
  }) as never);
  return { network, lookup };
}

/** Runs the clock until the promise settles, and says how many seconds that took. */
async function outcome(promise: Promise<unknown>, seconds: number) {
  let result: unknown = "still waiting";
  const began = Date.now();
  let took = 0;
  const done = promise.then((value) => value, (error: unknown) => error).then((value) => {
    result = value;
    took = (Date.now() - began) / 1_000;
  });
  await vi.advanceTimersByTimeAsync(seconds * 1_000);
  if (result !== "still waiting") await done;
  return { result, took };
}

const refused = (type: string) => ({
  status: "ERROR",
  errorResult: { result: { type: "txFeeBumpInnerFailed", innerResultPair: { result: { result: { type } } } } } as unknown as xdr.TransactionResult,
});

test("a number somebody else is already using can be tried again", async () => {
  for (const type of ["txBadSeq", "txInsufficientFee"]) {
    const { network } = stub({ send: refused(type) });
    const { result } = await outcome(network.submit(payment()), 1);
    expect(result).toMatchObject({ code: "bad_seq", retryable: true });
  }
  const { network } = stub({ send: refused("txBadAuth") });
  expect((await outcome(network.submit(payment()), 1)).result).toMatchObject({ code: "rejected", retryable: false });
});

test("a transaction that lost its number is given up in seconds, not when it expires", async () => {
  const { network } = stub({ account: { sequence: 8n, ledger: 102 }, transaction: { status: NOT_FOUND, ledger: 102 } });
  const { result, took } = await outcome(network.submit(payment()), 30);
  expect(result).toMatchObject({ code: "bad_seq", retryable: true });
  expect(took).toBeLessThan(10);
});

test("a transaction is never given up while it could still have succeeded", async () => {
  // The number is used, but the server that looks transactions up hasn't reached that ledger.
  const behind = stub({ account: { sequence: 8n, ledger: 102 }, transaction: { status: NOT_FOUND, ledger: 101 } });
  expect((await outcome(behind.network.submit(payment()), 30)).result).toBe("still waiting");
  // The number is still free, so the transaction can still land.
  const waiting = stub({ account: { sequence: 7n, ledger: 105 }, transaction: { status: NOT_FOUND, ledger: 105 } });
  expect((await outcome(waiting.network.submit(payment()), 30)).result).toBe("still waiting");
  // The number was used by this very transaction.
  const landed = stub({ account: { sequence: 8n, ledger: 102 }, transaction: { status: SUCCESS, ledger: 102 } });
  expect((await outcome(landed.network.submit(payment()), 30)).result).toEqual({ hash: HASH, ledger: 100 });
});
