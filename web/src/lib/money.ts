// Stellar tokens count in units of a ten-millionth.
const DECIMALS = 7;
const UNIT = 10n ** BigInt(DECIMALS);

export const units = (whole: number): bigint => BigInt(whole) * UNIT;

/** 15000000000n becomes "1,500". Cents appear only when there are any. */
export function money(amount: bigint): string {
  const sign = amount < 0n ? "-" : "";
  const size = amount < 0n ? -amount : amount;
  const whole = (size / UNIT).toString().replace(/\B(?=(\d{3})+$)/g, ",");
  const rest = (size % UNIT).toString().padStart(DECIMALS, "0").replace(/0+$/, "");
  return sign + whole + (rest ? `.${rest.padEnd(2, "0")}` : "");
}

/** Reads a typed amount such as "1,500.25". Returns null when it isn't a positive amount. */
export function parseMoney(text: string): bigint | null {
  const match = /^(\d{1,15})(?:\.(\d{1,7}))?$/.exec(text.trim().replaceAll(",", ""));
  if (!match) return null;
  const amount = BigInt(match[1] ?? "0") * UNIT + BigInt((match[2] ?? "").padEnd(DECIMALS, "0"));
  return amount > 0n ? amount : null;
}
