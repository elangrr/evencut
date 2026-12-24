// The numbers in the demo story and the messages between the page and the server.
import { units } from "../money.ts";

export const STORY = {
  /** What the shop earned before the story starts. */
  savings: units(1_000),
  /** What Ana offers for Ben's half. */
  price: units(2_000),
  backing: { amount: units(1_500), share_bps: 2_000, cap: units(1_800) },
  sale: units(100),
  /** What Ana tries to take out after she has sold: all of Ben's part of the sale. */
  attempt: units(80),
  /** Seconds Ben has to answer. */
  answerWindow: 3_600n,
} as const;

export const STEPS = ["fund", "open", "offer", "pledge", "ana-withdraw", "customer-pays"] as const;
export type Step = (typeof STEPS)[number];

/** What a transaction did. `hash` is null if it is on the ledger but too old to look up. */
export type Done = { what: Deed; hash: string | null };
export type Deed =
  | "accounts"
  | "opened"
  | "savings"
  | "joined"
  | "offered"
  | "pledged"
  | "collected"
  | "sold"
  | "bought"
  | "refused"
  | "paid"
  | "shared";

export type People = { ana: string; ben: string; citra: string; customer: string };

export type StartReply = {
  ok: true;
  session: string;
  /** Unsigned setup transaction, for Ben to sign. */
  setup: string;
  people: People;
  contract: string;
  /** The test dollar, as CODE:ISSUER. */
  token: string;
};
export type StepReply = {
  ok: true;
  done: Done[];
  retries: number;
  /** For `ana-withdraw`: the network's own words. */
  refusal?: string;
};
export type RelayReply = { ok: true; hash: string; ledger: number; retries: number };
export type ErrorReply = {
  ok: false;
  code: string;
  message: string;
  /** A fresh setup transaction, when the last one could no longer be used. */
  setup?: string;
};
