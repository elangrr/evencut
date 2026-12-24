// A session is a signed note the visitor carries. The server stores nothing.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Keypair } from "@stellar/stellar-sdk/base";
import type { People } from "../demo/story.ts";
import { contractAddress } from "../stellar/contract-address.ts";
import { Refusal } from "./reply.ts";

export type Session = {
  id: string;
  ben: string;
  /** Ledger at the start, so the demo's own history can be found quickly. */
  ledger: number;
  startedAt: number;
};
export type Role = "ana" | "citra" | "customer";
export type Cast = { keys: Record<Role, Keypair>; people: People; salt: Uint8Array; contract: string };

const MAX_AGE_MS = 6 * 60 * 60 * 1_000;

const mac = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest();

export function newSession(ben: string, ledger: number, now = Date.now()): Session {
  return { id: randomBytes(16).toString("hex"), ben, ledger, startedAt: now };
}

export function sealSession(secret: string, session: Session): string {
  const note = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${note}.${mac(secret, `session:${note}`).toString("base64url")}`;
}

export function openSession(secret: string, token: unknown, now = Date.now()): Session {
  const refuse = () => new Refusal("bad_session", "This demo has ended. Start a new one.", 401);
  if (typeof token !== "string") throw refuse();
  const [note, seal, ...rest] = token.split(".");
  if (!note || !seal || rest.length > 0) throw refuse();
  const given = Buffer.from(seal, "base64url");
  const expected = mac(secret, `session:${note}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw refuse();
  const session = JSON.parse(Buffer.from(note, "base64url").toString()) as Session;
  if (now - session.startedAt > MAX_AGE_MS) throw refuse();
  return session;
}

/** Derives everyone the server plays, and the account's address, from the session id. */
export function castOf(secret: string, session: Session): Cast {
  const key = (role: Role) => Keypair.fromRawEd25519Seed(mac(secret, `key:${session.id}:${role}`));
  const keys = { ana: key("ana"), citra: key("citra"), customer: key("customer") };
  const salt = new Uint8Array(createHash("sha256").update(`evencut:${session.id}`).digest());
  const people = {
    ana: keys.ana.publicKey(),
    ben: session.ben,
    citra: keys.citra.publicKey(),
    customer: keys.customer.publicKey(),
  };
  return { keys, people, salt, contract: contractAddress(people.ana, salt) };
}
