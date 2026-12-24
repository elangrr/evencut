// The server's side of the demo: it plays Ana, Citra and the customer.
//
// Each step first looks for its own result on the ledger, so running it twice
// is safe. Two copies running at once are safe too: both would use the same
// person's next sequence number, and the network accepts that number once.
import {
  Account,
  Address,
  Keypair,
  nativeToScVal,
  Operation,
  Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk/base";
import { Api } from "@stellar/stellar-sdk/rpc";
import { type Done, STORY, type Step } from "../demo/story.ts";
import { encodeArgs, type Info, State } from "../evencut/abi.ts";
import { EvenCut } from "../evencut/client.ts";
import { ChainError } from "../stellar/errors.ts";
import { Network, PASSPHRASE, type Receipt, sleep } from "../stellar/network.ts";
import type { Config } from "./config.ts";
import { accountHistory, firstGift, named, payments } from "./history.ts";
import { Refusal } from "./reply.ts";
import { type Cast, castOf, type Session } from "./session.ts";
import { buildSetup } from "./setup.ts";
import { findChannel, leaseChannel, payFees } from "./sponsor.ts";

/** The ledger's result code for a contract call that was turned down. */
const TRAPPED = "invokeHostFunctionTrapped";

export type StepResult = { done: Done[]; refusal?: string };

export class Stage {
  readonly network: Network;
  private readonly config: Config;
  private readonly session: Session;
  private readonly cast: Cast;
  private readonly account: EvenCut;

  constructor(config: Config, session: Session, network = new Network(config.rpcUrl)) {
    this.config = config;
    this.session = session;
    this.network = network;
    this.cast = castOf(config.demoSecret, session);
    this.account = new EvenCut(this.cast.contract);
  }

  get people() {
    return this.cast.people;
  }

  get contract() {
    return this.cast.contract;
  }

  run(step: Step, signedSetup?: unknown): Promise<StepResult> {
    switch (step) {
      case "fund":
        return this.fund(signedSetup);
      case "open":
        return this.open();
      case "offer":
        return this.offer();
      case "pledge":
        return this.pledge();
      case "ana-withdraw":
        return this.anaWithdraws();
      case "customer-pays":
        return this.customerPays();
    }
  }

  /** The setup transaction, unsigned. Ben signs it first and `fund` adds the rest. */
  async draftSetup(): Promise<Transaction> {
    const channel = leaseChannel(this.config.sponsor);
    const [account, maxTime] = await Promise.all([
      this.network.call(() => this.network.rpc.getAccount(channel.publicKey())),
      this.network.deadline(),
    ]);
    return this.setupFrom(account, maxTime);
  }

  private setupFrom(channel: Account, maxTime: number): Transaction {
    const { sponsor, token } = this.config;
    return buildSetup(channel, sponsor.publicKey(), token, this.people, maxTime);
  }

  private async fund(signedSetup: unknown): Promise<StepResult> {
    if (await this.benExists()) {
      const { token, tokenContract } = this.config;
      const hash = await firstGift(this.network, this.session.ledger, token, tokenContract, this.people.ana);
      return { done: [{ what: "accounts", hash: hash ?? null }] };
    }
    const setup = this.checkSetup(signedSetup);
    const { ana, citra, customer } = this.cast.keys;
    setup.tx.sign(setup.channel, this.config.sponsor, ana, citra, customer);
    try {
      const { hash } = await this.network.submit(payFees(this.config.sponsor, setup.tx));
      return { done: [{ what: "accounts", hash }] };
    } catch (error) {
      if (error instanceof ChainError && error.retryable) throw await this.staleSetup();
      throw error;
    }
  }

  /** Only Ben can sign for himself, so a setup that missed its chance goes back to him. */
  private async staleSetup(): Promise<Refusal> {
    const setup = (await this.draftSetup()).toXdr();
    return new Refusal("setup_stale", "The network was busy. Trying again.", 409, { setup });
  }

  /** Rebuilds the setup from the session and accepts only an identical transaction. */
  private checkSetup(envelope: unknown): { tx: Transaction; channel: Keypair } {
    const altered = new Refusal("bad_setup", "The setup was changed on its way here. Start again.", 403);
    let tx: Transaction;
    try {
      const parsed = TransactionBuilder.fromXdr(String(envelope), PASSPHRASE);
      if (!(parsed instanceof Transaction)) throw altered;
      tx = parsed;
    } catch {
      throw altered;
    }
    const channel = findChannel(this.config.sponsor, tx.source);
    if (!channel || !tx.timeBounds) throw altered;
    const before = new Account(tx.source, (BigInt(tx.sequence) - 1n).toString());
    const expected = this.setupFrom(before, Number(tx.timeBounds.maxTime));
    if (Buffer.compare(expected.hash(), tx.hash()) !== 0) throw altered;
    return { tx, channel };
  }

  private async benExists(): Promise<boolean> {
    const accountId = Keypair.fromPublicKey(this.people.ben).xdrAccountId();
    const key = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId }));
    const found = await this.network.call(() => this.network.rpc.getLedgerEntries(key));
    return found.entries.length > 0;
  }

  /** Ana opens the account while a customer pays what the shop has earned so far. */
  private async open(): Promise<StepResult> {
    const { ana } = this.cast.keys;
    const opened = this.once(
      async () => named(await this.history(), "opened")?.hash,
      ana,
      () =>
        Operation.createCustomContract({
          address: new Address(this.people.ana),
          wasmHash: Buffer.from(this.config.wasmHash, "hex"),
          salt: this.cast.salt,
          constructorArgs: encodeArgs("__constructor", {
            founder: this.people.ana,
            partner: this.people.ben,
            token: this.config.tokenContract,
            answer_window: STORY.answerWindow,
          }),
        }),
    );
    const [open, savings] = await Promise.all([opened, this.customerSends(0, STORY.savings)]);
    return {
      done: [
        { what: "opened", hash: open.hash },
        { what: "savings", hash: savings.hash },
      ],
    };
  }

  private async offer(): Promise<StepResult> {
    const { hash } = await this.once(
      async () => named(await this.history(), "offered")?.hash,
      this.cast.keys.ana,
      () => this.account.call("offer", { by: this.people.ana, price: STORY.price }),
    );
    return { done: [{ what: "offered", hash }] };
  }

  private async pledge(): Promise<StepResult> {
    const { hash } = await this.once(
      async () => named(await this.history(), "pledged")?.hash,
      this.cast.keys.citra,
      () => this.account.call("pledge", { backer: this.people.citra, ...STORY.backing }),
    );
    return { done: [{ what: "pledged", hash }] };
  }

  /** The nth payment from the customer to the account. */
  private customerSends(index: number, amount: bigint): Promise<{ hash: string }> {
    const { customer } = this.cast.keys;
    const { tokenContract } = this.config;
    return this.once(
      async () => {
        const sent = await payments(
          this.network, this.session.ledger, tokenContract, this.people.customer, this.contract,
        );
        return sent[index]?.hash;
      },
      customer,
      () =>
        Operation.invokeContractFunction({
          contract: tokenContract,
          function: "transfer",
          args: [
            nativeToScVal(this.people.customer, { type: "address" }),
            nativeToScVal(this.contract, { type: "address" }),
            nativeToScVal(amount, { type: "i128" }),
          ],
        }),
    );
  }

  private async customerPays(): Promise<StepResult> {
    await this.until(({ state, owner }) => state === State.Settled && owner === this.people.ben);
    const paid = await this.customerSends(1, STORY.sale);
    await this.until((info) => info.unbooked > 0n || info.paid > 0n);
    const shared = await this.once(
      async () => {
        const history = await this.history();
        const settled = history.findIndex((event) => event.topics[0] === "settled");
        return named(history.slice(settled + 1), "income_booked")?.hash;
      },
      this.cast.keys.customer,
      () => this.account.call("sync", {}),
    );
    return {
      done: [
        { what: "paid", hash: paid.hash },
        { what: "shared", hash: shared.hash },
      ],
    };
  }

  /**
   * Ana tries to take money out after selling. The transaction really goes to
   * the ledger, signed only by Ana, and the network turns it down there.
   *
   * Simulating the call says it needs the owner's permission. That part is left
   * out, because Ana can't give it. The cash has to be there first: without it
   * the account would refuse for lack of money, which proves nothing about access.
   */
  private async anaWithdraws(): Promise<StepResult> {
    const { ana, ben } = this.people;
    await this.until(({ state, owner, cash }) =>
      state === State.Settled && owner === ben && cash >= STORY.attempt,
    );
    const attempt = this.account.call("withdraw", { to: ana, amount: STORY.attempt });
    return this.network.persist(async () => {
      const simulated = await this.network.prepare(ana, attempt);
      const source = new Account(ana, (BigInt(simulated.sequence) - 1n).toString());
      const draft = new TransactionBuilder(source, {
        fee: "100",
        networkPassphrase: PASSPHRASE,
        timebounds: simulated.timeBounds,
        sorobanData: needsOf(simulated),
      })
        .addOperation(attempt)
        .build();
      const verdict = await this.network.simulate(draft, "enforce");
      if (!Api.isSimulationError(verdict)) throw new Error("the network let Ana withdraw");
      const refusal = /Error\(Auth, \w+\)/.exec(verdict.error)?.[0];
      if (!refusal) throw new ChainError("refused", verdict.error);

      draft.sign(this.cast.keys.ana);
      const failure = await this.network.submit(payFees(this.config.sponsor, draft)).then(
        () => new Error("the network let Ana withdraw"),
        (error: unknown) => error,
      );
      // Anything but the call being turned down isn't the refusal we want to show.
      const turnedDown =
        failure instanceof ChainError && failure.code === "failed" && failure.message === TRAPPED;
      if (!turnedDown) throw failure;
      return {
        done: [{ what: "refused", hash: failure.hash ?? null }],
        refusal: `${TRAPPED}: ${refusal}`,
      };
    });
  }

  /** Waits for the account to look right, because RPC servers can lag a ledger behind each other. */
  private async until(ready: (info: Info) => boolean): Promise<void> {
    for (let attempt = 0; attempt < 6; attempt++) {
      if (ready(await this.account.info(this.network))) return;
      this.network.retries++;
      await sleep(1_000);
    }
    throw new Refusal("too_early", "The account isn't at that point of the story yet.", 409);
  }

  private history() {
    return accountHistory(this.network, this.session.ledger, this.contract);
  }

  /** Does something as `actor`, unless `earlier` finds that it is already done. */
  private once(
    earlier: () => Promise<string | undefined>,
    actor: Keypair,
    operation: () => xdr.Operation,
  ): Promise<{ hash: string }> {
    return this.network.persist(async (): Promise<Pick<Receipt, "hash">> => {
      const hash = await earlier();
      if (hash) return { hash };
      const tx = await this.network.prepare(actor.publicKey(), operation());
      tx.sign(actor);
      return this.network.submit(payFees(this.config.sponsor, tx));
    });
  }
}

/** What a simulated transaction said it will read, write and spend. */
function needsOf(tx: Transaction): xdr.SorobanTransactionData {
  const envelope = tx.toEnvelope();
  const ext = envelope.type === "envelopeTypeTx" ? envelope.value.tx.ext : undefined;
  if (ext?.type !== "sorobanData") throw new Error("the transaction was never simulated");
  return ext.value;
}
