// Runs real mode on testnet with the same functions /new and /a/[contract] use.
// The one difference from the pages is that plain keys sign in place of Freighter.
import { Keypair, nativeToScVal, Operation, xdr } from "@stellar/stellar-sdk/base";
import { State } from "../src/lib/evencut/abi.ts";
import { actOn } from "../src/lib/evencut/act.ts";
import { readAddress, readAmount, readShare } from "../src/lib/evencut/forms.ts";
import { openAccount } from "../src/lib/evencut/open.ts";
import { type AccountState, readAccount, readPledge } from "../src/lib/evencut/read.ts";
import { units } from "../src/lib/money.ts";
import { Network, PUBLIC_RPC_URL, sleep } from "../src/lib/stellar/network.ts";
import { keySigner, type Signer, signed } from "../src/lib/stellar/signer.ts";

const site = process.argv[2] ?? "http://127.0.0.1:3100";
const { EVENCUT_WASM_HASH: wasmHash = "", DEMO_TOKEN: testDollar = "" } = process.env;
const network = new Network(PUBLIC_RPC_URL);
const GIFT = units(10_000);
let checks = 0;
let lateReads = 0;

const began = performance.now();
const stories = { "buying with a backer": withBacker, "buying alone": alone, "another currency": otherCurrency };
const outcomes = await Promise.allSettled(Object.values(stories).map((story) => story()));
Object.keys(stories).forEach((name, index) => {
  const outcome = outcomes[index]!;
  console.log(outcome.status === "fulfilled" ? `pass  ${name}, account ${outcome.value}` : `FAIL  ${name}: ${outcome.reason}`);
});
const failed = outcomes.filter(({ status }) => status === "rejected").length;
console.log(`\n${outcomes.length - failed} of ${outcomes.length} stories passed, ${checks} checks`);
console.log(`${lateReads} reads repeated because the RPC server was behind`);
console.log(`${((performance.now() - began) / 1_000).toFixed(0)}s`);
if (failed) process.exitCode = 1;

async function withBacker(): Promise<string> {
  const [founder, partner, backer, spare] = await Promise.all([person(), person(), person(), person()]);
  const contract = await openAccount(founder, { wasmHash, partner: partner.address, currency: "", days: 3 });
  const act = actOn.bind(null, site, contract) as Act;
  const see = viewer(contract);

  const invited = await see(partner, ({ info }) => info.state === State.Pending);
  check("the partner sees the currency before joining", invited.currency.kind === "xlm");
  check("the partner sees the window before joining", invited.info.answer_window === 259_200n);
  await pay(founder, contract, invited.info.token, "40");
  await act(partner, "join", {});
  await see(partner, ({ info }) => info.state === State.Active && info.cash === units(40));

  const payment = { by: founder.address, to: readAddress(` ${spare.address} `), amount: readAmount("10") };
  await act(founder, "propose", payment);
  const proposed = (await see(partner, ({ payments }) => payments.length === 1)).payments[0]!;
  check("the partner sees who proposed what", proposed.proposer === founder.address && proposed.amount === units(10));
  await refused("The other partner has to approve this payment.", () =>
    act(founder, "approve", { by: founder.address, id: proposed.id }),
  );
  await act(partner, "approve", { by: partner.address, id: proposed.id });
  await see(partner, ({ info, payments }) => info.cash === units(30) && payments.length === 0);

  await act(founder, "offer", { by: founder.address, price: readAmount("100.00") });
  const { price } = (await see(partner, ({ info }) => info.state === State.Offered)).info;
  const promise = (who: Signer, amount: string, share: string, cap: string) =>
    act(who, "pledge", {
      backer: who.address, amount: readAmount(amount), share_bps: readShare(share), cap: readAmount(cap),
    });
  await Promise.all([promise(backer, "60", "12.5", "90"), promise(spare, "20", "1", "25")]);
  await see(spare, ({ info, mine }) => info.pledged === units(80) && mine?.pledge?.amount === units(20));

  const found = await readPledge(contract, backer.address);
  if (!found) throw new Error("the backer's pledge can't be found");
  const terms = { ...found, backer: backer.address };
  const other = "The price or the backer's terms aren't the ones you agreed to.";
  await refused(other, () => act(partner, "buy", { price: price - 1n, terms }));
  await refused(other, () => act(partner, "buy", { price, terms: { ...terms, cap: terms.cap + 1n } }));
  await act(partner, "buy", { price, terms });
  const bought = await see(partner, ({ info }) => info.state === State.Settled);
  check("the partner owns the account, with a backer", bought.info.owner === partner.address && bought.info.backer === backer.address);

  await Promise.all([
    act(founder, "claim", { who: founder.address }),
    act(partner, "claim", { who: partner.address }),
    act(spare, "unpledge", { backer: spare.address }),
  ]);
  await see(spare, ({ info, mine }) => info.owed === 0n && info.pledged === 0n && mine?.pledge === null);

  await pay(spare, contract, invited.info.token, "8");
  await see(partner, ({ info }) => info.unbooked === units(8));
  await act(partner, "sync", {});
  await see(backer, ({ info, mine }) => mine?.owed === units(1) && info.cash === units(7));
  await Promise.all([
    act(backer, "claim", { who: backer.address }),
    act(partner, "withdraw", { to: readAddress(partner.address), amount: readAmount("7") }),
  ]);
  await see(partner, ({ info }) => info.cash === 0n && info.owed === 0n);

  // The site paid every relayed fee, so these balances are exact to the last unit.
  check("the partner paid 40, got 15 and withdrew 7", (await holds(partner)) === GIFT - units(40 - 15 - 7));
  check("the backer paid 60 and got 1", (await holds(backer)) === GIFT - units(59));
  return contract;
}

/** The moves the first story doesn't make: reclaim, cancel and buying without a backer. */
async function alone(): Promise<string> {
  const [founder, partner] = await Promise.all([person(), person()]);
  await rejects("yourself as partner", () =>
    openAccount(founder, { wasmHash, partner: founder.address, currency: "", days: 14 }),
  );
  const contract = await openAccount(founder, { wasmHash, partner: partner.address, currency: "", days: 14 });
  const act = actOn.bind(null, site, contract) as Act;
  const see = viewer(contract);
  const { info } = await see(null, (now) => now.info.state === State.Pending);

  await pay(founder, contract, info.token, "5");
  await act(founder, "reclaim", {});
  await see(founder, ({ mine }) => mine?.owed === units(5));
  await act(founder, "claim", { who: founder.address });
  await act(partner, "join", {});
  await see(partner, (now) => now.info.state === State.Active && now.info.cash === 0n);
  await act(partner, "propose", { by: partner.address, to: partner.address, amount: units(1) });
  const [open] = (await see(founder, ({ payments }) => payments.length === 1)).payments;
  await act(founder, "cancel_payment", { by: founder.address, id: open!.id });
  await see(founder, ({ payments }) => payments.length === 0);
  await act(founder, "offer", { by: founder.address, price: units(3) });
  await see(partner, (now) => now.info.state === State.Offered);
  await act(partner, "buy", { price: units(3), terms: null });
  const { info: end } = await see(partner, (now) => now.info.state === State.Settled);
  check("the partner bought without a backer", end.owner === partner.address && end.backer === null);
  check("the founder is owed the price and their own money", end.owed === units(6));
  return contract;
}

async function otherCurrency(): Promise<string> {
  const [founder, partner] = await Promise.all([person(), person()]);
  const choices = { wasmHash, partner: partner.address, days: 30 };
  await rejects("a currency nobody has issued", () =>
    openAccount(founder, { ...choices, currency: `NOPE:${partner.address}` }),
  );
  const contract = await openAccount(founder, { ...choices, currency: testDollar });
  const { currency } = await viewer(contract)(partner, ({ info }) => info.state === State.Pending);
  const [symbol, issuer] = testDollar.split(":");
  check("the partner sees the code and the full issuer",
    currency.kind === "asset" && currency.symbol === symbol && currency.issuer === issuer);
  return contract;
}

type Act = <M extends Parameters<typeof actOn>[3]>(
  signer: Signer, method: M, args: Parameters<typeof actOn<M>>[4],
) => Promise<void>;

function check(what: string, holdsTrue: boolean): void {
  if (!holdsTrue) throw new Error(`not true: ${what}`);
  checks++;
}

async function refused(message: string, move: () => Promise<unknown>): Promise<void> {
  const error = await move().then(() => null, (reason: { plain?: string; message: string }) => reason);
  check(`refused with "${message}"`, (error?.plain ?? error?.message) === message);
}

async function rejects(what: string, move: () => Promise<unknown>): Promise<void> {
  check(`refuses ${what}`, await move().then(() => false, () => true));
}

/** Reads the account as the page does, again if this RPC server hasn't caught up. */
function viewer(contract: string) {
  return async (who: Signer | null, ready: (now: AccountState) => boolean): Promise<AccountState> => {
    for (let attempt = 0; attempt < 10; attempt++) {
      const now = await readAccount(contract, wasmHash, who?.address ?? null);
      if (ready(now)) {
        checks++;
        return now;
      }
      lateReads++;
      await sleep(1_000);
    }
    throw new Error(`the account never looked like ${ready}`);
  };
}

async function person(): Promise<Signer> {
  const signer = keySigner(Keypair.random());
  await network.call(async () => {
    const response = await fetch(`https://friendbot.stellar.org?addr=${signer.address}`);
    if (!response.ok && (await holds(signer)) === 0n) throw new Error(`friendbot said ${response.status}`);
  });
  while ((await holds(signer)) === 0n) await sleep(1_000);
  return signer;
}

async function holds({ address }: Signer): Promise<bigint> {
  const accountId = Keypair.fromPublicKey(address).xdrAccountId();
  const key = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId }));
  const { entries } = await network.call(() => network.rpc.getLedgerEntries(key));
  const entry = entries[0]?.val;
  return entry?.type === "account" ? entry.account.balance : 0n;
}

/** An ordinary payment into the account, as a customer's wallet would send it. */
async function pay(from: Signer, contract: string, token: string, amount: string): Promise<void> {
  const args = [
    nativeToScVal(from.address, { type: "address" }),
    nativeToScVal(contract, { type: "address" }),
    nativeToScVal(readAmount(amount), { type: "i128" }),
  ];
  const transfer = Operation.invokeContractFunction({ contract: token, function: "transfer", args });
  await network.submit(await signed(network, from, transfer));
}
