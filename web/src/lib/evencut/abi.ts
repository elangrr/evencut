// The contract interface from docs/CONTRACT.md, as data.
// test/abi.test.ts checks every name and type here against the built wasm.
import { nativeToScVal, scValToNative, type xdr } from "@stellar/stellar-sdk/base";

export const State = { Pending: 0, Active: 1, Offered: 2, Settled: 3 } as const;
export type State = (typeof State)[keyof typeof State];

/** Contract types, mapped to their TypeScript form. */
type Values = {
  address: string;
  i128: bigint;
  u32: number;
  u64: bigint;
  State: State;
  "option<address>": string | null;
  "option<Terms>": Terms | null;
};
export type TypeName = keyof Values;
type Shape = Readonly<Record<string, TypeName>>;
type Typed<S extends Shape> = { -readonly [K in keyof S]: Values[S[K]] };

const PLEDGE = { amount: "i128", share_bps: "u32", cap: "i128" } as const satisfies Shape;
const TERMS = { backer: "address", ...PLEDGE } as const satisfies Shape;
const PAYMENT = { proposer: "address", to: "address", amount: "i128" } as const satisfies Shape;
const INFO = {
  founder: "address",
  partner: "address",
  token: "address",
  answer_window: "u64",
  state: "State",
  cash: "i128",
  locked: "i128",
  pledged: "i128",
  owed: "i128",
  unbooked: "i128",
  payment_count: "u32",
  // The offer: null and 0 until there is one, then kept as a record.
  offerer: "option<address>",
  price: "i128",
  deadline: "u64",
  owner: "option<address>",
  // The backer's claim on income: null and 0 without one.
  backer: "option<address>",
  share_bps: "u32",
  cap: "i128",
  paid: "i128",
} as const satisfies Shape;

export const structs: Readonly<Record<string, Shape>> = {
  Info: INFO,
  Pledge: PLEDGE,
  Terms: TERMS,
  Payment: PAYMENT,
};
export type Info = Typed<typeof INFO>;
export type Pledge = Typed<typeof PLEDGE>;
export type Terms = Typed<typeof TERMS>;
export type Payment = Typed<typeof PAYMENT>;

const SIGNATURES = {
  __constructor: { founder: "address", partner: "address", token: "address", answer_window: "u64" },
  join: {},
  reclaim: {},
  propose: { by: "address", to: "address", amount: "i128" },
  approve: { by: "address", id: "u32" },
  cancel_payment: { by: "address", id: "u32" },
  offer: { by: "address", price: "i128" },
  pledge: { backer: "address", amount: "i128", share_bps: "u32", cap: "i128" },
  unpledge: { backer: "address" },
  sell: { price: "i128" },
  buy: { price: "i128", terms: "option<Terms>" },
  expire: {},
  claim: { who: "address" },
  withdraw: { to: "address", amount: "i128" },
  sync: {},
  info: {},
  owed: { who: "address" },
  pledge_of: { who: "address" },
  payment: { id: "u32" },
} as const satisfies Record<string, Shape>;

export const signatures: Readonly<Record<Method, Shape>> = SIGNATURES;
export type Method = keyof typeof SIGNATURES;
export type Args<M extends Method> = Typed<(typeof SIGNATURES)[M]>;

const VIEWS = ["info", "owed", "pledge_of", "payment"] as const satisfies readonly Method[];
/** Functions a person can sign for. The relay pays for these and nothing else. */
export const ACTIONS: ReadonlySet<string> = new Set(
  Object.keys(SIGNATURES).filter(
    (name) => name !== "__constructor" && !(VIEWS as readonly string[]).includes(name),
  ),
);

/** Contract error codes, in plain words. */
export const ERRORS: Readonly<Record<number, { name: string; message: string }>> = {
  1: { name: "InvalidOwner", message: "The two partners must be two different people." },
  2: { name: "InvalidWindow", message: "The time to answer must be between 1 hour and 90 days." },
  3: { name: "WrongState", message: "The account has moved on, so this is no longer possible." },
  4: { name: "NotOwner", message: "Only the two partners can do this." },
  5: { name: "InvalidAmount", message: "That amount can't be used here." },
  6: { name: "InvalidRecipient", message: "The account can't pay itself." },
  7: { name: "PaymentNotFound", message: "That payment proposal is no longer open." },
  8: { name: "OwnProposal", message: "The other partner has to approve this payment." },
  9: { name: "InsufficientCash", message: "The account doesn't hold that much." },
  10: { name: "OfferExpired", message: "The time to answer this offer has run out." },
  11: { name: "OfferStillOpen", message: "The other partner still has time to answer." },
  12: { name: "OwnerCannotPledge", message: "A partner can't also be the backer." },
  13: { name: "InvalidTerms", message: "The share must be 0.01% to 100%, with a limit above zero." },
  14: { name: "PledgeExists", message: "This backer already has money pledged here." },
  15: { name: "PledgeNotFound", message: "This backer has no money pledged here." },
  16: { name: "TermsMismatch", message: "The price or the backer's terms aren't the ones you agreed to." },
  17: { name: "NothingOwed", message: "There is nothing to collect." },
  18: { name: "TokenFailed", message: "The payment was refused. Check that there is enough money for it." },
  19: { name: "Overflow", message: "That number is too large." },
};

function encode(type: TypeName, value: unknown): xdr.ScVal {
  switch (type) {
    case "address":
    case "i128":
    case "u32":
    case "u64":
      return nativeToScVal(value, { type });
    case "option<Terms>": {
      if (value === null) return nativeToScVal(null);
      const fields = Object.entries(TERMS).map(([name, kind]) => [name, ["symbol", kind]]);
      return nativeToScVal(value, { type: Object.fromEntries(fields) });
    }
    default:
      throw new Error(`no function takes a ${type}`);
  }
}

export function encodeArgs<M extends Method>(method: M, args: Args<M>): xdr.ScVal[] {
  const values = args as Record<string, unknown>;
  return Object.entries(signatures[method]).map(([name, type]) => encode(type, values[name]));
}

/** A missing value comes back as undefined or null, depending on where it sits. */
export function decodeOption<T>(value: xdr.ScVal): T | null {
  return (scValToNative(value) as T | null | undefined) ?? null;
}

export function decodeInfo(value: xdr.ScVal): Info {
  const raw = scValToNative(value) as Info;
  return { ...raw, offerer: raw.offerer ?? null, owner: raw.owner ?? null, backer: raw.backer ?? null };
}
