import { Asset, Keypair } from "@stellar/stellar-sdk/base";
import { expect, test } from "vitest";
import { identify } from "@/lib/evencut/currency.ts";
import { readAddress, readAmount, readCurrency, readShare } from "@/lib/evencut/forms.ts";
import { PASSPHRASE } from "@/lib/stellar/network.ts";

const issuer = Keypair.random().publicKey();
const usd = new Asset("USD", issuer);

test("forms read good input and explain bad input", () => {
  expect(readAmount("1,500.25")).toBe(15_002_500_000n);
  expect(readAddress(` ${issuer}\n`)).toBe(issuer);
  expect([readShare("12.5"), readShare("0.01"), readShare("100")]).toEqual([1_250, 1, 10_000]);
  expect(readCurrency(" ").isNative()).toBe(true);
  expect(readCurrency(`USD:${issuer}`).equals(usd)).toBe(true);
  for (const bad of ["", "0", "-1", "1e3"]) expect(() => readAmount(bad)).toThrow("above zero");
  for (const bad of ["", "0", "101", "x"]) expect(() => readShare(bad)).toThrow("percent");
  for (const bad of ["USD", "USD:x", `:${issuer}`, `USD:${issuer}:x`]) {
    expect(() => readCurrency(bad)).toThrow("CODE:ISSUER");
  }
  expect(() => readAddress("me")).toThrow("start with G or C");
});

test("a currency's name is believed only when its address proves it", () => {
  const real = usd.contractId(PASSPHRASE);
  const fake = new Asset("USD", Keypair.random().publicKey()).contractId(PASSPHRASE);
  expect(identify(real, `USD:${issuer}`)).toEqual({ kind: "asset", symbol: "USD", issuer });
  for (const claim of [`USD:${issuer}`, "native", "XLM", ""]) {
    expect(identify(fake, claim)).toEqual({ kind: "unknown", symbol: "units", contract: fake });
  }
  expect(identify(Asset.native().contractId(PASSPHRASE), "anything")).toEqual({ kind: "xlm", symbol: "XLM" });
});
