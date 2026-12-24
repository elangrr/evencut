import { Account, Asset, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk/base";
import { afterEach, describe, expect, test, vi } from "vitest";
import { money, parseMoney, units } from "@/lib/money.ts";
import type { Config } from "@/lib/server/config.ts";
import { limit } from "@/lib/server/limits.ts";
import { route } from "@/lib/server/reply.ts";
import { castOf, newSession, openSession, sealSession } from "@/lib/server/session.ts";
import { buildSetup } from "@/lib/server/setup.ts";
import { channelKey, CHANNEL_COUNT, findChannel, leaseChannel } from "@/lib/server/sponsor.ts";
import { Stage } from "@/lib/server/steps.ts";
import { Network, PASSPHRASE } from "@/lib/stellar/network.ts";

const SECRET = "s".repeat(64);
const ben = Keypair.random();
const sponsor = Keypair.random();
const token = new Asset("TESTUSD", sponsor.publicKey());

afterEach(() => vi.restoreAllMocks());

describe("sessions", () => {
  const session = newSession(ben.publicKey(), 100);

  test("open again only with the same secret, unchanged and in time", () => {
    const sealed = sealSession(SECRET, session);
    expect(openSession(SECRET, sealed)).toEqual(session);
    const later = Date.now() + 7 * 60 * 60 * 1_000;
    expect(() => openSession(SECRET, sealed, later)).toThrow("ended");
    const forged = Buffer.from(JSON.stringify({ ...session, ben: sponsor.publicKey() })).toString("base64url");
    const seal = sealed.split(".")[1];
    for (const bad of [`${forged}.${seal}`, `${sealed}x`, sealed.slice(0, -1), `${sealed}.`, "", ".", null, 5]) {
      expect(() => openSession(SECRET, bad)).toThrow("ended");
    }
    expect(() => openSession("t".repeat(64), sealed)).toThrow("ended");
  });

  test("the cast is the same every time and different between sessions, roles and secrets", () => {
    const cast = castOf(SECRET, session);
    expect(castOf(SECRET, session)).toEqual(cast);
    const other = castOf(SECRET, newSession(ben.publicKey(), 100));
    const foreign = castOf("t".repeat(64), session);
    const keys = [cast, other, foreign].flatMap(({ keys: { ana, citra, customer } }) =>
      [ana, citra, customer].map((key) => key.publicKey()),
    );
    expect(new Set(keys).size).toBe(9);
    expect(new Set([cast.contract, other.contract, foreign.contract]).size).toBe(3);
  });
});

describe("the setup transaction", () => {
  const config: Config = {
    sponsor, demoSecret: SECRET, wasmHash: "a".repeat(64), token,
    tokenContract: token.contractId(PASSPHRASE), rpcUrl: "https://stub.invalid",
  };
  const session = newSession(ben.publicKey(), 100);
  const channel = channelKey(sponsor, 0).publicKey();

  /** Local stub of the network: nobody exists yet and nothing may be sent. */
  function stageOnStub() {
    const network = new Network("https://stub.invalid");
    vi.spyOn(network.rpc, "getLedgerEntries").mockResolvedValue({ entries: [], latestLedger: 100 });
    const submit = vi.spyOn(network, "submit").mockResolvedValue({ hash: "stub", ledger: 101 });
    return { stage: new Stage(config, session, network), submit };
  }
  const setup = (edit: (builder: TransactionBuilder) => void = () => {}, from = channel, owner = ben.publicKey()) => {
    const people = { ...castOf(SECRET, session).people, ben: owner };
    const tx = buildSetup(new Account(from, "5"), sponsor.publicKey(), token, people, 2_000_000_000);
    const builder = TransactionBuilder.cloneFrom(tx, { fee: "100", networkPassphrase: PASSPHRASE });
    edit(builder);
    const built = builder.build();
    built.sign(ben);
    return built.toXdr();
  };

  test("is sent when it is exactly what the server drafted", async () => {
    const { stage, submit } = stageOnStub();
    await expect(stage.run("fund", setup())).resolves.toEqual({ done: [{ what: "accounts", hash: "stub" }] });
    expect(submit).toHaveBeenCalledOnce();
  });

  test("is refused when anything in it was changed", async () => {
    const { stage, submit } = stageOnStub();
    const steal = Operation.payment({
      destination: ben.publicKey(), asset: Asset.native(), amount: "9000", source: sponsor.publicKey(),
    });
    const altered = [
      setup((builder) => builder.addOperation(steal)),
      setup((builder) => builder.clearOperationAt(0)),
      setup((builder) => void (builder.timebounds = { minTime: 1, maxTime: 2_000_000_000 })),
      setup(undefined, sponsor.publicKey()),
      setup(undefined, ben.publicKey()),
      setup(undefined, channel, Keypair.random().publicKey()),
      "junk", undefined, null, 4,
    ];
    for (const envelope of altered) {
      await expect(stage.run("fund", envelope)).rejects.toMatchObject({ code: "bad_setup" });
    }
    expect(submit).not.toHaveBeenCalled();
  });
});

test("channels are distinct, recognised, and not handed out twice in a row", () => {
  const leased = Array.from({ length: CHANNEL_COUNT }, () => leaseChannel(sponsor, 1).publicKey());
  expect(new Set(leased).size).toBe(CHANNEL_COUNT);
  expect(findChannel(sponsor, leased[0]!)?.publicKey()).toBe(leased[0]);
  expect(findChannel(sponsor, ben.publicKey())).toBeUndefined();
});

test("each visitor has their own limit, and it runs out and comes back", () => {
  const from = (ip: string) => new Request("http://site/", { headers: { "x-real-ip": ip } });
  for (let count = 0; count < 60; count++) limit(from("1.1.1.1"), "start", 1_000);
  expect(() => limit(from("1.1.1.1"), "start", 1_000)).toThrow("Too many tries");
  expect(() => limit(from("2.2.2.2"), "start", 1_000)).not.toThrow();
  expect(() => limit(from("1.1.1.1"), "relay", 1_000)).not.toThrow();
  expect(() => limit(from("1.1.1.1"), "start", 1_000 + 600_000)).not.toThrow();
});

test("an unexpected error reaches neither the visitor nor the log", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const secret = sponsor.secret();
  const response = await route(async () => {
    throw new Error(`broke while holding ${secret}`);
  })(new Request("http://site/api"));
  expect(response.status).toBe(500);
  expect(await response.json()).toMatchObject({ ok: false, code: "server_error" });
  expect(JSON.stringify(warn.mock.calls)).not.toContain(secret);
});

test("money reads and prints whole and part amounts", () => {
  expect([units(1_500), 12_345_000_000n, 5_000_000n, 1n, -units(2), 0n].map(money)).toEqual(
    ["1,500", "1,234.50", "0.50", "0.0000001", "-2", "0"],
  );
  expect(["1,500", " 0.5 ", "12.3456789", "0", "-1", "1.23456789", "", "abc"].map(parseMoney)).toEqual(
    [units(1_500), 5_000_000n, 123_456_789n, null, null, null, null, null],
  );
});
