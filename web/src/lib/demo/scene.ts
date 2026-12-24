// What the page shows. Kept apart from the Stellar code so the page can load first.
import type { Done, People } from "./story.ts";
import type { Snapshot } from "./visitor.ts";

export type Scene = {
  people: People | null;
  contract: string | null;
  /** Transactions so far, oldest first. */
  done: Done[];
  /** The account as last read from the ledger. */
  now: Snapshot | null;
  /** The network's own words when it turned Ana down. */
  refusal: string | null;
};

export const EMPTY_SCENE: Scene = { people: null, contract: null, done: [], now: null, refusal: null };
