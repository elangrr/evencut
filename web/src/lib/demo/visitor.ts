// The visitor's side of the demo. The page and scripts/demo-check both use it,
// so the check exercises what a visitor's browser really does.
import { Asset, Keypair, TransactionBuilder } from "@stellar/stellar-sdk/base";
import { type Args, type Info, type Method, State } from "../evencut/abi.ts";
import { EvenCut } from "../evencut/client.ts";
import { balances } from "../stellar/balances.ts";
import { ChainError, type ChainErrorCode } from "../stellar/errors.ts";
import { Network, PASSPHRASE, PUBLIC_RPC_URL } from "../stellar/network.ts";
import {
  type Deed,
  type Done,
  type ErrorReply,
  type People,
  type RelayReply,
  type StartReply,
  type Step,
  type StepReply,
  STORY,
} from "./story.ts";

/** What the server said when it refused, in words for the visitor. */
export class DemoError extends Error {
  readonly code: string;
  readonly setup: string | undefined;

  constructor(reply: Omit<ErrorReply, "ok">) {
    super(reply.message);
    this.name = "DemoError";
    this.code = reply.code;
    this.setup = reply.setup;
  }
}

export type Snapshot = {
  info: Info;
  /** What each person holds themselves. */
  wallets: Record<"ana" | "ben" | "citra", bigint>;
  /** What the account has set aside for each person. */
  aside: Record<"ana" | "ben" | "citra", bigint>;
};

/** Enough to carry on after a reload. It stays in this browser tab. */
export type SavedVisitor = { secret: string; start: StartReply };

const REPLY_TIMEOUT_MS = 110_000;
const SERVER_RETRY_WAITS = [500, 1_500, 3_000];

export class Visitor {
  readonly network: Network;
  /** Retries the server reported making for us. */
  serverRetries = 0;
  private readonly origin: string;
  private readonly key: Keypair;
  private started: StartReply | undefined;

  constructor(origin: string, saved?: SavedVisitor) {
    this.origin = origin;
    this.network = new Network(PUBLIC_RPC_URL);
    this.key = saved ? Keypair.fromSecret(saved.secret) : Keypair.random();
    this.started = saved?.start;
  }

  get saved(): SavedVisitor | null {
    return this.started ? { secret: this.key.secret(), start: this.started } : null;
  }

  get people(): People {
    return this.start.people;
  }

  get contract(): string {
    return this.start.contract;
  }

  get retries(): number {
    return this.network.retries + this.serverRetries;
  }

  private get start(): StartReply {
    if (!this.started) throw new Error("the demo hasn't started");
    return this.started;
  }

  /** Creates everyone's accounts. */
  async begin(): Promise<Done[]> {
    this.started ??= await this.post<StartReply>("/api/demo/start", { ben: this.key.publicKey() });
    let setup = this.started.setup;
    for (let attempt = 1; ; attempt++) {
      try {
        return (await this.step("fund", this.signSetup(setup))).done;
      } catch (error) {
        if (!(error instanceof DemoError) || !error.setup || attempt >= 5) throw error;
        setup = error.setup;
        this.network.retries++;
      }
    }
  }

  /** Ben signs only for his own account: accept test dollars and accept the sponsor's help. */
  private signSetup(envelope: string): string {
    const tx = TransactionBuilder.fromXdr(envelope, PASSPHRASE);
    const me = this.key.publicKey();
    const allowed = new Set(["changeTrust", "endSponsoringFutureReserves"]);
    const mine = tx.operations.filter((operation) => operation.source === me);
    if ("innerTransaction" in tx || tx.source === me || mine.some(({ type }) => !allowed.has(type))) {
      throw new DemoError({ code: "bad_setup", message: "The setup isn't what this page expected. Start again." });
    }
    tx.sign(this.key);
    return tx.toXdr();
  }

  /** Asks the server to play its part. Safe to repeat. */
  async step(step: Step, xdr?: string): Promise<StepReply> {
    const reply = await this.post<StepReply>("/api/demo/step", { session: this.start.session, step, xdr });
    this.serverRetries += reply.retries;
    return reply;
  }

  join(): Promise<Done> {
    return this.act("joined", "join", {}, ({ info }) => info.state !== State.Pending);
  }

  /** Moves what the account has set aside for Ben into his own hands. */
  collect(): Promise<Done> {
    return this.act("collected", "claim", { who: this.people.ben }, ({ aside }) => aside.ben === 0n);
  }

  sell(): Promise<Done> {
    const { ana } = this.people;
    return this.act("sold", "sell", { price: STORY.price }, ({ info }) => info.owner === ana);
  }

  buyWithCitra(): Promise<Done> {
    const { ben, citra } = this.people;
    const terms = { backer: citra, ...STORY.backing };
    return this.act("bought", "buy", { price: STORY.price, terms }, ({ info }) => info.owner === ben);
  }

  async snapshot(): Promise<Snapshot> {
    const { ana, ben, citra } = this.people;
    const account = new EvenCut(this.contract);
    const [code, issuer] = this.start.token.split(":");
    const token = new Asset(code ?? "", issuer);
    const [info, held, ...aside] = await Promise.all([
      account.info(this.network),
      balances(this.network, token, [ana, ben, citra]),
      ...[ana, ben, citra].map((who) => account.owed(this.network, who)),
    ]);
    const each = (list: bigint[]) => ({ ana: list[0] ?? 0n, ben: list[1] ?? 0n, citra: list[2] ?? 0n });
    return { info, wallets: each(held), aside: each(aside) };
  }

  /** Reads the account until it shows what we know has happened. */
  async snapshotWhen(ready: (now: Snapshot) => boolean): Promise<Snapshot> {
    for (let attempt = 1; ; attempt++) {
      const now = await this.snapshot();
      if (ready(now)) return now;
      if (attempt === 10) throw new ChainError("unreachable", "the ledger never showed the change");
      this.network.retries++;
      await new Promise((resolve) => setTimeout(resolve, 700));
    }
  }

  /** Signs one call as Ben, here in the browser, and has the server pay the fee. */
  private async act<M extends Method>(
    what: Deed,
    method: M,
    args: Args<M>,
    happened: (now: Snapshot) => boolean,
  ): Promise<Done> {
    const operation = new EvenCut(this.contract).call(method, args);
    try {
      return await this.network.persist(async () => {
        const tx = await this.network.prepare(this.key.publicKey(), operation);
        tx.sign(this.key);
        const reply = await this.post<RelayReply>("/api/relay", { xdr: tx.toXdr() }).catch(rebuildable);
        this.serverRetries += reply.retries;
        return { what, hash: reply.hash };
      });
    } catch (error) {
      // If only the reply was lost, the ledger already shows it as done.
      const done = await this.snapshot().then(happened, () => false);
      if (done) return { what, hash: null };
      throw error;
    }
  }

  private async post<T extends { ok: true }>(path: string, body: object): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const reply = await this.send<T>(path, body);
      if (reply?.ok) return reply;
      const wait = SERVER_RETRY_WAITS[attempt];
      const temporary = !reply || reply.code === "unreachable" || reply.code === "server_error";
      if (!temporary || wait === undefined) {
        const lost = { code: "offline", message: "We can't reach the site. Check your connection and try again." };
        throw new DemoError(reply ?? lost);
      }
      this.network.retries++;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }

  /** Null when no readable reply came back. */
  private async send<T>(path: string, body: object): Promise<T | ErrorReply | null> {
    try {
      const response = await fetch(new URL(path, this.origin), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REPLY_TIMEOUT_MS),
      });
      return (await response.json()) as T | ErrorReply;
    } catch {
      return null;
    }
  }
}

/** Turns "the network never took it" back into an error that `persist` knows how to retry. */
function rebuildable(error: unknown): never {
  const codes: ChainErrorCode[] = ["bad_seq", "expired"];
  const code = error instanceof DemoError ? codes.find((known) => known === error.code) : undefined;
  throw code ? new ChainError(code, "the relay could not place it") : error;
}

/** A sentence for the visitor, whatever went wrong. */
export function explain(error: unknown): string {
  if (error instanceof ChainError) return error.plain;
  if (error instanceof DemoError) return error.message;
  return "Something went wrong on this page. Try again.";
}
