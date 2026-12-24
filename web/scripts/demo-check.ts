// Plays the demo on testnet through the site, the way a visitor's browser does.
// A run passes only if every step worked and the ledger ends with the right numbers.
import { parseArgs } from "node:util";
import { Play } from "../src/lib/demo/play.ts";
import { Visitor } from "../src/lib/demo/visitor.ts";
import { units } from "../src/lib/money.ts";

const { values } = parseArgs({
  options: {
    url: { type: "string", default: "http://127.0.0.1:3100" },
    runs: { type: "string", default: "50" },
    path: { type: "string", default: "buy" },
    "at-once": { type: "string", default: "8" },
  },
});
const runs = Number(values.runs);
const atOnce = Number(values["at-once"]);
const path = values.path;
if (!(runs > 0) || !(atOnce > 0) || (path !== "buy" && path !== "sell")) {
  throw new Error("usage: demo-check [--runs 50] [--path buy|sell] [--at-once 8] [--url URL]");
}

type Result = { ok: boolean; seconds: number; retries: number; parts: Record<string, number>; problem?: string };

const results: Result[] = [];
let next = 0;
const began = performance.now();
await Promise.all(Array.from({ length: Math.min(atOnce, runs) }, worker));
report();

async function worker(slot: number): Promise<void> {
  // Visitors don't arrive in the same instant.
  await new Promise((resolve) => setTimeout(resolve, slot * 400));
  while (next < runs) {
    const number = ++next;
    const result = await playOnce();
    results.push(result);
    const outcome = result.ok ? "pass" : `FAIL ${result.problem}`;
    console.log(`${String(number).padStart(3)}  ${result.seconds.toFixed(1)}s  ${result.retries} retries  ${outcome}`);
  }
}

async function playOnce(): Promise<Result> {
  const visitor = new Visitor(values.url);
  const play = new Play(visitor);
  const parts: Record<string, number> = {};
  const start = performance.now();
  const timed = async (name: string, part: Promise<void>) => {
    const from = performance.now();
    await part;
    parts[name] = (performance.now() - from) / 1_000;
  };
  let problem: string | undefined;
  try {
    await timed("open", play.open());
    await timed("join, offer", play.sit());
    if (path === "buy") {
      await timed("backer", play.meetCitra());
      await timed("buy", play.buy());
      await timed("customer pays", play.customerPays());
      await timed("Ana refused", play.anaTries());
      problem = wrongAfterBuying(play);
    } else {
      await timed("sell", play.sell());
      problem = wrongAfterSelling(play);
    }
  } catch (error) {
    const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    problem = `${detail} (after ${play.scene.done.at(-1)?.what ?? "nothing"}, account ${play.scene.contract})`;
  }
  const seconds = (performance.now() - start) / 1_000;
  return { ok: !problem, seconds, retries: visitor.retries, parts, ...(problem ? { problem } : {}) };
}

function wrongAfterBuying({ scene }: Play): string | undefined {
  const { now, people, refusal, done } = scene;
  if (!now || !people) return "the ledger was never read";
  return firstWrong({
    "Ben owns the shop": now.info.owner === people.ben,
    "the shop holds 80": now.info.cash === units(80),
    "Citra has 20 set aside": now.aside.citra === units(20) && now.info.paid === units(20),
    "Ana has 4,500 set aside": now.aside.ana === units(4_500),
    "Ben paid his 500": now.wallets.ben === 0n,
    "the network refused Ana": refusal?.includes("Error(Auth,") === true,
    "every step has a transaction": done.length === 11 && done.every(({ hash }) => hash !== null),
  });
}

function wrongAfterSelling({ scene }: Play): string | undefined {
  const { now, people, done } = scene;
  if (!now || !people) return "the ledger was never read";
  return firstWrong({
    "Ana owns the shop": now.info.owner === people.ana,
    "Ben holds 2,500": now.wallets.ben === units(2_500),
    "nothing is left aside for Ben": now.aside.ben === 0n,
    "Ana has 500 set aside": now.aside.ana === units(500),
    "every step has a transaction": done.length === 7 && done.every(({ hash }) => hash !== null),
  });
}

function firstWrong(expected: Record<string, boolean>): string | undefined {
  const wrong = Object.entries(expected).find(([, holds]) => !holds);
  return wrong && `not true: ${wrong[0]}`;
}

function report(): void {
  const passes = results.filter(({ ok }) => ok);
  const times = passes.map(({ seconds }) => seconds).sort((a, b) => a - b);
  const median = times.length ? (times[(times.length - 1) >> 1]! + times[times.length >> 1]!) / 2 : NaN;
  const retries = results.reduce((sum, result) => sum + result.retries, 0);
  console.log(`\npath            ${path}, ${atOnce} at once, ${((performance.now() - began) / 1_000).toFixed(0)}s in all`);
  console.log(`passed          ${passes.length} of ${runs}`);
  console.log(`failed          ${results.length - passes.length}`);
  console.log(`product retries ${retries} in ${results.filter((result) => result.retries > 0).length} runs`);
  console.log(`median          ${median.toFixed(1)}s`);
  console.log(`slowest         ${(times.at(-1) ?? NaN).toFixed(1)}s`);
  for (const name of Object.keys(passes[0]?.parts ?? {})) {
    const list = passes.map(({ parts }) => parts[name] ?? 0).sort((a, b) => a - b);
    console.log(`  ${name.padEnd(14)}median ${list[list.length >> 1]?.toFixed(1)}s, slowest ${list.at(-1)?.toFixed(1)}s`);
  }
  if (passes.length !== runs) process.exitCode = 1;
}
