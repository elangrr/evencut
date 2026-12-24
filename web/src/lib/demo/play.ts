// The demo as a series of scenes. The page shows them and scripts/demo-check runs them.
import { State } from "../evencut/abi.ts";
import { EMPTY_SCENE, type Scene } from "./scene.ts";
import { type Done, STORY } from "./story.ts";
import type { Snapshot, Visitor } from "./visitor.ts";

/** What a reload needs to carry on. The account itself is read again from the ledger. */
export type SavedPlay = { scene: Omit<Scene, "now">; finished: string[] };

export class Play {
  scene: Scene;
  private readonly visitor: Visitor;
  private readonly show: (scene: Scene) => void;
  private readonly parts = new Map<string, Promise<void>>();
  private readonly finished = new Set<string>();

  constructor(visitor: Visitor, show: (scene: Scene) => void = () => {}, saved?: SavedPlay) {
    this.visitor = visitor;
    this.show = show;
    this.scene = { ...EMPTY_SCENE, ...saved?.scene };
    for (const name of saved?.finished ?? []) {
      this.finished.add(name);
      this.parts.set(name, Promise.resolve());
    }
  }

  get saved(): SavedPlay {
    const { now: _, ...scene } = this.scene;
    return { scene, finished: [...this.finished] };
  }

  /** Reads the account as it is, after a reload. */
  refresh(): Promise<void> {
    return this.look(() => true);
  }

  /** Ana opens the shared account and the shop's savings arrive. */
  async open(): Promise<void> {
    await this.part("accounts", async () => {
      this.note(await this.visitor.begin());
      this.change({ people: this.visitor.people, contract: this.visitor.contract });
    });
    await this.part("open", async () => {
      this.note((await this.visitor.step("open")).done);
      await this.look(({ info }) => info.cash + info.unbooked >= STORY.savings);
    });
  }

  /** Ben joins, and Ana names her price. */
  async sit(): Promise<void> {
    await this.open();
    await this.part("join", async () => this.note([await this.visitor.join()]));
    await this.part("offer", async () => {
      this.note((await this.visitor.step("offer")).done);
      await this.look((now) => now.info.state === State.Offered);
    });
  }

  /** Ben takes his share of the savings while Citra puts in her money. */
  async meetCitra(): Promise<void> {
    await Promise.all([
      this.part("collect", async () => this.note([await this.visitor.collect()])),
      this.part("pledge", async () => this.note((await this.visitor.step("pledge")).done)),
    ]);
    await this.part("pledged", () => this.look((now) => now.info.pledged > 0n && now.wallets.ben > 0n));
  }

  async buy(): Promise<void> {
    await this.meetCitra();
    await this.part("buy", async () => {
      this.note([await this.visitor.buyWithCitra()]);
      await this.look((now) => now.info.owner === this.visitor.people.ben);
    });
  }

  /** Comes after the payment, so that there is money for Ana to try to take. */
  async anaTries(): Promise<void> {
    await this.customerPays();
    await this.part("ana", async () => {
      const { done, refusal } = await this.visitor.step("ana-withdraw");
      this.note(done);
      this.change({ refusal: refusal ?? null });
    });
  }

  async customerPays(): Promise<void> {
    await this.part("customer", async () => {
      this.note((await this.visitor.step("customer-pays")).done);
      await this.look((now) => now.info.paid > 0n);
    });
  }

  async sell(): Promise<void> {
    await this.part("sell", async () => {
      this.note([await this.visitor.sell()]);
      await this.look((now) => now.info.owner === this.visitor.people.ana);
    });
    await this.part("collect", async () => {
      this.note([await this.visitor.collect()]);
      await this.look((now) => now.aside.ben === 0n && now.wallets.ben > 0n);
    });
  }

  /** Runs a part once. After a failure it can be run again, and what worked is kept. */
  private part(name: string, run: () => Promise<void>): Promise<void> {
    const started = this.parts.get(name);
    if (started) return started;
    const running = run().then(
      () => {
        this.finished.add(name);
        // The last thing shown must already count this part as finished, so a reload skips it.
        this.show(this.scene);
      },
      (error: unknown) => {
        this.parts.delete(name);
        throw error;
      },
    );
    this.parts.set(name, running);
    return running;
  }

  private note(done: Done[]): void {
    const known = new Set(this.scene.done.map(({ what }) => what));
    this.change({ done: [...this.scene.done, ...done.filter(({ what }) => !known.has(what))] });
  }

  private async look(ready: (now: Snapshot) => boolean): Promise<void> {
    this.change({ now: await this.visitor.snapshotWhen(ready) });
  }

  private change(part: Partial<Scene>): void {
    this.scene = { ...this.scene, ...part };
    this.show(this.scene);
  }
}
