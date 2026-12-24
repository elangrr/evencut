"use client";

import { useEffect, useState } from "react";
import { ExplorerLink } from "@/components/explorer-link.tsx";
import { Action, Problem, Waiting } from "@/components/task-ui.tsx";
import { useTask } from "@/components/use-task.ts";
import { type Info, State } from "@/lib/evencut/abi.ts";
import type { AccountState } from "@/lib/evencut/read.ts";
import { money } from "@/lib/money.ts";
import { Actions } from "./actions.tsx";

export function AccountView({ contract, wasmHash }: { contract: string; wasmHash: string }) {
  const [me, setMe] = useState<string | null>(null);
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
    const address = await connect();
    setState(await readAccount(contract, wasmHash, address));
    setMe(address);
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

  const { info, symbol } = state;
  const name = (address: string) => nameOf(address, info, me);
  return (
    <>
      <h1 className="text-4xl sm:text-5xl">{headline(info, name)}</h1>
      <p className="text-base">
        <ExplorerLink to={{ contract }}>See this account on the explorer</ExplorerLink>
      </p>
      <Money info={info} symbol={symbol} />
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
      {state.mine && <Actions contract={contract} state={state} mine={state.mine} name={name} changed={refresh} />}
    </>
  );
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
