// Everything that talks to the Stellar network: build, simulate, send, wait, retry.
// Runs in the browser, on the server and in scripts/demo-check.
import {
  Account,
  type FeeBumpTransaction,
  Keypair,
  Networks,
  type Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk/base";
import { Api, assembleTransaction, Server } from "@stellar/stellar-sdk/rpc";
import { ChainError } from "./errors.ts";

export const PASSPHRASE: string = Networks.TESTNET;
export const PUBLIC_RPC_URL = "https://soroban-testnet.stellar.org";

/** How long the network may take to include a transaction before we build a new one. */
const VALID_SECONDS = 40;
const POLL_MS = 700;
/** A transaction normally lands within a ledger, about 5 seconds. After this we check whether it still can. */
const LATE_MS = 6_000;
/**
 * Another transaction has this sequence number. If that one is still waiting,
 * the network takes ours for a replacement and asks for ten times the fee.
 */
const NUMBER_TAKEN: ReadonlySet<string> = new Set(["txBadSeq", "txInsufficientFee"]);
const INCLUSION_FEE = "100";
/** Room for the ledger to change between simulating and running. */
const SPARE_INSTRUCTIONS = 2_000_000;

/** The all-zero address. It stands in as the source of read-only calls. */
const NOBODY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export type Receipt = { hash: string; ledger: number };
export type Signed = Transaction | FeeBumpTransaction;
export type Operation = xdr.Operation;

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class Network {
  readonly rpc: Server;
  /** Retries made so far, so callers can report them. */
  retries = 0;

  constructor(url: string) {
    this.rpc = new Server(url, { timeout: 15_000 });
  }

  /** Repeats a read, or a send of the same signed transaction, until the network answers. */
  async call<T>(request: () => Promise<T>): Promise<T> {
    const waits = [300, 800, 1_500, 3_000];
    for (let attempt = 0; ; attempt++) {
      try {
        return await request();
      } catch (error) {
        const wait = waits[attempt];
        if (wait === undefined) throw new ChainError("unreachable", describe(error));
        this.retries++;
        await sleep(wait);
      }
    }
  }

  /** The time by which a new transaction must land, on the network's clock and not this device's. */
  async deadline(): Promise<number> {
    const latest = await this.call(() => this.rpc.getLatestLedger());
    return Number(latest.closeTime) + VALID_SECONDS;
  }

  /**
   * Builds a transaction for one contract call and simulates it.
   *
   * RPC servers can lag a ledger behind each other, so a refusal is only
   * believed once it has held for `patience` tries.
   */
  async prepare(source: string, operation: Operation, patience = 5): Promise<Transaction> {
    for (let attempt = 1; ; attempt++) {
      const [account, maxTime] = await Promise.all([
        this.call(() => this.rpc.getAccount(source)),
        this.deadline(),
      ]);
      const draft = new TransactionBuilder(account, {
        fee: INCLUSION_FEE,
        networkPassphrase: PASSPHRASE,
        timebounds: { minTime: 0, maxTime },
      })
        .addOperation(operation)
        .build();
      const result = await this.simulate(draft);
      if (!Api.isSimulationError(result)) return assembleTransaction(draft, result).build();
      if (attempt >= patience) throw new ChainError("refused", result.error);
      this.retries++;
      await sleep(1_000);
    }
  }

  simulate(tx: Transaction, authMode?: Api.SimulationAuthMode): Promise<Api.SimulateTransactionResponse> {
    return this.call(() =>
      this.rpc.simulateTransaction(tx, { cpuInstructions: SPARE_INSTRUCTIONS }, authMode),
    );
  }

  /** Reads from a contract. Nothing is signed or sent. */
  async view(operation: Operation): Promise<xdr.ScVal> {
    const tx = new TransactionBuilder(new Account(NOBODY, "0"), { fee: INCLUSION_FEE, networkPassphrase: PASSPHRASE })
      .addOperation(operation)
      .setTimeout(0)
      .build();
    const result = await this.simulate(tx);
    if (Api.isSimulationError(result)) throw new ChainError("refused", result.error);
    if (!result.result) throw new ChainError("refused", "the call returned nothing");
    return result.result.retval;
  }

  /** Sends a signed transaction and waits until it is in a ledger. Safe to call twice. */
  async submit(tx: Signed): Promise<Receipt> {
    for (;;) {
      const sent = await this.call(() => this.rpc.sendTransaction(tx));
      if (sent.status === "PENDING" || sent.status === "DUPLICATE") return this.settle(sent.hash, tx);
      if (sent.status === "ERROR") {
        const reason = resultCode(sent.errorResult);
        const code = NUMBER_TAKEN.has(reason) ? "bad_seq" : reason === "txTooLate" ? "expired" : "rejected";
        throw new ChainError(code, reason, { hash: sent.hash });
      }
      if (sent.latestLedgerCloseTime > maxTime(tx)) throw new ChainError("expired", "network busy");
      this.retries++;
      await sleep(1_000);
    }
  }

  private async settle(hash: string, tx: Signed): Promise<Receipt> {
    const late = Date.now() + LATE_MS;
    for (;;) {
      await sleep(POLL_MS);
      const passed = Date.now() > late ? await this.ledgerPast(tx) : undefined;
      const found = await this.call(() => this.rpc.getTransaction(hash));
      if (found.status === Api.GetTransactionStatus.SUCCESS) return { hash, ledger: found.ledger };
      if (found.status === Api.GetTransactionStatus.FAILED) {
        throw new ChainError("failed", resultCode(found.resultXdr), { hash, ledger: found.ledger });
      }
      // This server has reached that ledger and doesn't know our transaction, so another one took its number.
      if (passed !== undefined && found.latestLedger >= passed) {
        throw new ChainError("bad_seq", "another transaction took this number", { hash });
      }
      if (found.latestLedgerCloseTime > maxTime(tx)) {
        throw new ChainError("expired", "not included in time", { hash });
      }
    }
  }

  /** A ledger by which the transaction's sequence number was used up, or undefined if it is still free. */
  private async ledgerPast(tx: Signed): Promise<number | undefined> {
    const { source, sequence } = innermost(tx);
    const accountId = Keypair.fromPublicKey(source).xdrAccountId();
    const key = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId }));
    const { entries, latestLedger } = await this.call(() => this.rpc.getLedgerEntries(key));
    const entry = entries[0]?.val;
    return entry?.type === "account" && entry.account.seqNum >= BigInt(sequence) ? latestLedger : undefined;
  }

  /** Runs `once` again when the network took nothing, so nothing can happen twice. */
  async persist<T>(once: () => Promise<T>, attempts = 5): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await once();
      } catch (error) {
        const again = error instanceof ChainError && error.retryable && attempt < attempts;
        if (!again) throw error;
        this.retries++;
        await sleep(500 * attempt);
      }
    }
  }
}

function innermost(tx: Signed): Transaction {
  return "innerTransaction" in tx ? tx.innerTransaction : tx;
}

function maxTime(tx: Signed): number {
  return Number(innermost(tx).timeBounds?.maxTime ?? 0);
}

/** The most specific result code in a transaction result, such as `invokeHostFunctionTrapped`. */
export function resultCode(result: xdr.TransactionResult | undefined): string {
  if (!result) return "unknown";
  const outer = result.result;
  const inner = outer.type === "txFeeBumpInnerFailed" ? outer.innerResultPair.result.result : outer;
  if (inner.type !== "txFailed") return inner.type;
  for (const operation of inner.results) {
    if (operation.type !== "opInner") return operation.type;
    const detail = operation.tr.value as { type?: string };
    if (detail.type && !detail.type.endsWith("Success")) return detail.type;
  }
  return inner.type;
}

function describe(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) return String(error.message);
  return "no answer";
}
