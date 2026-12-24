// How the account page follows the wallet. A stand-in answers the real wallet library in the
// wallet's own message format, the way the browser extension does.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { PASSPHRASE } from "@/lib/stellar/network.ts";
import type { Signer } from "@/lib/stellar/signer.ts";

const [ANA, BEN] = ["GANA", "GBEN"];
const MAINNET = "Public Global Stellar Network ; September 2015";

/** The wallet: who is selected, on which network, and who has approved this site. */
let wallet: { selected: string; network: string; approved: string[]; asked: string[] };
let seen: { address: string | null; otherNetwork: boolean }[];
let latest: Signer | null;
let stop: () => void;

function answer(request: { type: string }) {
  switch (request.type) {
    case "REQUEST_CONNECTION_STATUS":
      return { isConnected: true };
    case "REQUEST_PUBLIC_KEY":
      return { publicKey: wallet.approved.includes(wallet.selected) ? wallet.selected : "" };
    case "REQUEST_NETWORK_DETAILS":
      return { networkDetails: { network: "ANY", networkPassphrase: wallet.network } };
    case "SUBMIT_TRANSACTION":
      return { signedTransaction: "signed", signerAddress: wallet.selected };
  }
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  wallet = { selected: ANA, network: PASSPHRASE, approved: [ANA], asked: [] };
  seen = [];
  latest = null;
  const listeners = new Set<(event: object) => void>();
  const page = {
    location: { origin: "https://site.invalid" },
    addEventListener: (_: string, listener: (event: object) => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: (event: object) => void) => listeners.delete(listener),
    postMessage: (request: { type: string; messageId: number }) => {
      wallet.asked.push(request.type);
      const data = { source: "FREIGHTER_EXTERNAL_MSG_RESPONSE", messagedId: request.messageId, ...answer(request) };
      queueMicrotask(() => [...listeners].forEach((listener) => listener({ source: page, data })));
    },
  };
  vi.stubGlobal("window", page);
  const { follow } = await import("@/lib/stellar/wallet.ts");
  stop = follow((signer, otherNetwork) => {
    latest = signer;
    seen.push({ address: signer?.address ?? null, otherNetwork });
  });
  await vi.advanceTimersByTimeAsync(100);
});

afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("a wallet that approved the site before is connected by itself, and a switch is followed", async () => {
  expect(seen).toEqual([{ address: ANA, otherNetwork: false }]);
  wallet.approved.push(BEN);
  wallet.selected = BEN;
  await vi.advanceTimersByTimeAsync(1_500);
  expect(seen.slice(1)).toEqual([{ address: BEN, otherNetwork: false }]);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(seen).toHaveLength(2);
});

test("a wallet that hasn't approved the site is never shown as connected, and no popup is opened for it", async () => {
  wallet.selected = BEN;
  await vi.advanceTimersByTimeAsync(1_500);
  expect(seen.at(-1)).toEqual({ address: null, otherNetwork: false });
  expect(wallet.asked).not.toContain("REQUEST_ACCESS");
});

test("another network disconnects the page and says why, until it is switched back", async () => {
  wallet.network = MAINNET;
  await vi.advanceTimersByTimeAsync(1_500);
  expect(seen.at(-1)).toEqual({ address: null, otherNetwork: true });
  wallet.network = PASSPHRASE;
  await vi.advanceTimersByTimeAsync(1_500);
  expect(seen.at(-1)).toEqual({ address: ANA, otherNetwork: false });
});

test("a signature from any other wallet is refused", async () => {
  await expect(latest?.sign("draft")).resolves.toBe("signed");
  wallet.selected = BEN;
  await expect(latest?.sign("draft")).rejects.toMatchObject({ code: "wrong_account" });
});

test("nothing is reported after the page stops following", async () => {
  stop();
  wallet.network = MAINNET;
  await vi.advanceTimersByTimeAsync(5_000);
  expect(seen).toHaveLength(1);
});
