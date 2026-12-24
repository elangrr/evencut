// Turns what people type into values the contract takes, or a message that says what to fix.
import { Asset, StrKey } from "@stellar/stellar-sdk/base";
import { DemoError } from "../demo/visitor.ts";
import { parseMoney } from "../money.ts";

export const invalid = (message: string) => new DemoError({ code: "invalid", message });

export function readAmount(text: string): bigint {
  const amount = parseMoney(text);
  if (amount === null) throw invalid("Enter an amount above zero, such as 250 or 99.50.");
  return amount;
}

export function readAddress(text: string): string {
  const address = text.trim();
  if (StrKey.isValidEd25519PublicKey(address) || StrKey.isValidContract(address)) return address;
  throw invalid("That address doesn't look right. It should start with G or C.");
}

/** Reads a percentage such as "12.5" as hundredths of a percent. */
export function readShare(text: string): number {
  const share = Math.round(Number(text) * 100);
  if (share >= 1 && share <= 10_000) return share;
  throw invalid("The share must be between 0.01 and 100 percent.");
}

/** Empty means XLM. */
export function readCurrency(text: string): Asset {
  if (!text.trim()) return Asset.native();
  const [code = "", issuer = "", ...rest] = text.trim().split(":");
  if (rest.length > 0 || !/^[A-Za-z0-9]{1,12}$/.test(code) || !StrKey.isValidEd25519PublicKey(issuer)) {
    throw invalid("Write the currency as CODE:ISSUER, or leave it empty for XLM.");
  }
  return new Asset(code, issuer);
}
