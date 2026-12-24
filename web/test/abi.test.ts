// Checks our hand-written interface against the contract code that is on testnet.
import { existsSync, readFileSync } from "node:fs";
import { Keypair, scValToNative, type xdr } from "@stellar/stellar-sdk/base";
import { Spec } from "@stellar/stellar-sdk/contract";
import { describe, expect, test } from "vitest";
import { ACTIONS, encodeArgs, ERRORS, signatures, State, structs } from "@/lib/evencut/abi.ts";

// scripts/setup-testnet saves the code the site uses here, as read back from testnet.
const wasm = new URL("../node_modules/.cache/evencut/evencut.wasm", import.meta.url);
if (!existsSync(wasm)) throw new Error("Run scripts/setup-testnet first: it saves the contract to check against.");
const spec = Spec.fromWasm(readFileSync(wasm));

function nameOf(type: xdr.ScSpecTypeDef): string {
  if (type.type === "scSpecTypeUdt") return type.udt.name.toString();
  if (type.type === "scSpecTypeOption") return `option<${nameOf(type.option.valueType)}>`;
  return type.type.replace("scSpecType", "").toLowerCase();
}

describe("the interface matches the built contract", () => {
  test("functions and their arguments, in order", () => {
    const built = Object.fromEntries(
      spec.funcs().map((f) => [f.name.toString(), f.inputs.map((i) => [i.name.toString(), nameOf(i.type)])]),
    );
    const ours = Object.fromEntries(
      Object.entries(signatures).map(([name, args]) => [name, Object.entries(args)]),
    );
    expect(ours).toEqual(built);
  });

  test.each(Object.keys(structs))("the fields of %s", (name) => {
    const entry = spec.findEntry(name);
    if (entry.type !== "scSpecEntryUdtStructV0") throw new Error(`${name} is not a struct`);
    const built = Object.fromEntries(entry.udtStructV0.fields.map((f) => [f.name.toString(), nameOf(f.type)]));
    expect(structs[name]).toEqual(built);
  });

  test("states and error codes", () => {
    const states = spec.findEntry("State");
    if (states.type !== "scSpecEntryUdtEnumV0") throw new Error("State is not an enum");
    expect(State).toEqual(Object.fromEntries(states.udtEnumV0.cases.map((c) => [c.name.toString(), c.value])));
    const built = spec.errorCases().map((c) => [String(c.value), c.name.toString()]);
    expect(Object.entries(ERRORS).map(([code, { name }]) => [code, name])).toEqual(built);
  });
});

test("arguments encode the way the contract's own spec encodes them", () => {
  const backer = Keypair.random().publicKey();
  const terms = { backer, amount: 15n, share_bps: 2_000, cap: 18n };
  const hex = (values: xdr.ScVal[]) => values.map((value) => value.toXdr("hex"));
  expect(hex(encodeArgs("buy", { price: 20n, terms }))).toEqual(
    hex(spec.funcArgsToScVals("buy", { price: 20n, terms })),
  );
  expect(scValToNative(encodeArgs("buy", { price: 20n, terms: null })[1]!)).toBeNull();
  const pledge = { backer, amount: 15n, share_bps: 2_000, cap: 18n };
  expect(hex(encodeArgs("pledge", pledge))).toEqual(hex(spec.funcArgsToScVals("pledge", pledge)));
});

test("the relay's list has every action and no view or constructor", () => {
  expect([...ACTIONS].sort()).toEqual(
    ["approve", "buy", "cancel_payment", "claim", "expire", "join", "offer", "pledge", "propose",
      "reclaim", "sell", "sync", "unpledge", "withdraw"],
  );
});
