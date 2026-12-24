"use client";

import { useEffect, useState } from "react";
import { ExplorerLink } from "@/components/explorer-link.tsx";
import { Action, Problem, Waiting } from "@/components/task-ui.tsx";
import { useTask } from "@/components/use-task.ts";
import { type Info, State } from "@/lib/evencut/abi.ts";
import type { AccountState } from "@/lib/evencut/read.ts";
import { money } from "@/lib/money.ts";
import type { Currency } from "@/lib/evencut/currency.ts";
import type { Signer } from "@/lib/stellar/signer.ts";
import { Actions } from "./actions.tsx";

export function AccountView({ contract, wasmHash }: { contract: string; wasmHash: string }) {
  const [signer, setSigner] = useState<Signer | null>(null);
  const me = signer?.address ?? null;
  const [state, setState] = useState<AccountState | null>(null);
  const reading = useTask(async () => {
    const { readAccount } = await import("@/lib/evencut/read.ts");
    setState(await readAccount(contract, wasmHash, me));
  });
  const connecting = useTask(async () => {
    const [{ connect }, { readAccount }] = await Promise.all([
      import("@/lib/stellar/wallet.ts"),
      import("@/lib/evencut/read.ts"),
    ]);
    const person = await connect();
    setState(await readAccount(contract, wasmHash, person.address));
    setSigner(person);
  });
  const refresh = reading.run;
  useEffect(refresh, [refresh]);

  if (!state) {
    return (
      <>
        <h1 className="text-4xl">Shared account</h1>
        {reading.status === "failed" ? <Problem task={reading} /> : <Waiting>Reading the account</Waiting>}
      </>
    );
  }

  const { info, currency } = state;
  const { symbol } = currency;
  const name = (address: string) => nameOf(address, info, me);
  return (
    <>
      <h1 className="text-4xl sm:text-5xl">{headline(info, name)}</h1>
      <p className="text-base">
        <ExplorerLink to={{ contract }}>See this account on the explorer</ExplorerLink>
      </p>
      <Money info={info} symbol={symbol} />
      {info.state !== State.Settled && <Terms info={info} currency={currency} />}
      {info.state === State.Offered && (
        <p>
          The price is {money(info.price)} {symbol} for half. The answer is due by{" "}
          {new Date(Number(info.deadline) * 1_000).toLocaleString()}.
        </p>
      )}
      {info.backer && (
        <p>
          {name(info.backer)} gets {info.share_bps / 100}% of income, up to {money(info.cap)} {symbol}. So far{" "}
          {money(info.paid)} has been set aside.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {!me && (
          <Action task={connecting} busy="Waiting for Freighter">
            Connect Freighter
          </Action>
        )}
        <button type="button" className="button is-quiet" onClick={refresh}>
          {reading.status === "working" ? "Reading" : "Refresh"}
        </button>
      </div>
      <Problem task={connecting} />
      <Problem task={reading} />
      {signer && state.mine && (
        <Actions contract={contract} signer={signer} state={state} mine={state.mine} name={name} changed={refresh} />
      )}
    </>
  );
}

/** What a partner should know before joining. Anyone can read it without a wallet. */
function Terms({ info, currency }: { info: Info; currency: Currency }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-2xl">{info.state === State.Pending ? "Before you join" : "The terms"}</h2>
      <p>
        {currency.kind === "xlm" && "This account holds XLM, Stellar's own currency."}
        {currency.kind === "asset" && (
          <>
            This account holds {currency.symbol}, issued by <code className="break-all">{currency.issuer}</code>. Anyone
            can issue a currency with that name, so check that this is the issuer you expect.
          </>
        )}
        {currency.kind === "unknown" && (
          <strong>
            We don't recognise this account's currency, and it could be worthless. Its contract is{" "}
            <code className="break-all">{currency.contract}</code>. Don't join unless you know what it is.
          </strong>
        )}
      </p>
      <p>
        Each partner has {windowText(info.answer_window)} to answer an offer. If you miss it, you have sold your half at
        whatever price was named, even 1.
      </p>
      {info.state === State.Pending && (
        <p>Money paid in before the partner joins becomes shared when they join. Until then the founder can take it back.</p>
      )}
    </section>
  );
}

function windowText(seconds: bigint): string {
  const hours = Number(seconds) / 3_600;
  const [count, unit] = hours >= 48 ? [hours / 24, "days"] : [hours, hours === 1 ? "hour" : "hours"];
  return `${Number(count.toFixed(1))} ${unit}`;
}

function Money({ info, symbol }: { info: Info; symbol: string }) {
  const lines: [string, bigint][] = [
    [info.state === State.Settled ? "Cash, the owner's" : "Shared cash", info.cash],
    ["New income, not counted yet", info.unbooked],
    ["Price locked by the offer", info.locked],
    ["Pledged by backers", info.pledged],
    ["Set aside to be collected", info.owed],
  ];
  return (
    <dl className="grid gap-2 rounded-xl bg-white p-5">
      {lines.map(([label, amount], index) =>
        index > 0 && amount === 0n ? null : (
          <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-6">
            <dt>{label}</dt>
            <dd className="amount text-xl">
              {money(amount)} {symbol}
            </dd>
          </div>
        ),
      )}
    </dl>
  );
}

function headline(info: Info, name: (address: string) => string): string {
  switch (info.state) {
    case State.Pending:
      return `Waiting for ${name(info.partner)} to join`;
    case State.Active:
      return "Shared by two partners";
    case State.Offered:
      return `${capital(name(info.offerer ?? ""))} named a price`;
    case State.Settled:
      return ownerLine(name(info.owner ?? ""));
  }
}

const ownerLine = (owner: string) => `${capital(owner)} ${owner === "you" ? "are" : "is"} now the only owner`;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function nameOf(address: string, info: Info, me: string | null): string {
  if (address === me) return "you";
  if (address === info.founder) return "the founder";
  if (address === info.partner) return "the other partner";
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}
