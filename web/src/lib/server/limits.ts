// Requests per visitor, kept in memory. On a host with several server instances
// each one counts separately, so this slows abuse down and doesn't stop it.
import { Refusal } from "./reply.ts";

const WINDOW_MS = 10 * 60 * 1_000;
/** Each start costs the sponsor about 6 XLM in reserves. A shared office still fits in 60. */
const LIMITS = { start: 60, step: 600, relay: 600 } as const;
const MAX_TRACKED = 10_000;

const seen = new Map<string, { count: number; resetAt: number }>();

export function limit(request: Request, kind: keyof typeof LIMITS, now = Date.now()): void {
  const key = `${kind} ${visitor(request)}`;
  let entry = seen.get(key);
  if (!entry || entry.resetAt <= now) {
    if (seen.size >= MAX_TRACKED) forgetOld(now);
    entry = { count: 0, resetAt: now + WINDOW_MS };
    seen.set(key, entry);
  }
  entry.count++;
  if (entry.count > LIMITS[kind]) {
    throw new Refusal("slow_down", "Too many tries from your network. Wait a few minutes.", 429);
  }
}

/** Vercel sets x-real-ip itself, so a visitor can't choose it there. */
function visitor(request: Request): string {
  return request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for") ?? "local";
}

function forgetOld(now: number): void {
  for (const [key, entry] of seen) if (entry.resetAt <= now) seen.delete(key);
  if (seen.size >= MAX_TRACKED) seen.clear();
}
