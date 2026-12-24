"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Cake } from "@/components/cake.tsx";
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
  const { signer, otherNetwork, connecting } = useWallet();
  const me = signer?.address ?? null;
  const { state, reading, refresh } = useAccount(contract, wasmHash, me);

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
  const canConnect = !me && !otherNetwork;
  return (
    <>
      <h1 className="text-4xl sm:text-5xl">{headline(info, name)}</h1>
      <p className="text-base">
        <ExplorerLink to={{ contract }}>See this account on the explorer</ExplorerLink>
      </p>
      <Summary info={info} currency={currency} name={name} />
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
      <p role="status">{walletLine(info, me, otherNetwork)}</p>
      <div className="flex flex-wrap gap-3">
        {canConnect && (
          <Action task={connecting} busy="Waiting for Varial">
            Connect Varial
          </Action>
        )}
        <button type="button" className="button is-quiet" onClick={refresh}>
          {reading.status === "working" ? "Reading" : "Refresh"}
        </button>
      </div>
      {canConnect && <Problem task={connecting} />}
      <Problem task={reading} />
      {signer && state.mine?.address === me && (
        <Actions key={me} contract={contract} signer={signer} state={state} mine={state.mine} name={name} changed={refresh} />
      )}
    </>
  );
}

/** The wallet selected in Varial. The page follows it, so switching there is enough. */
function useWallet() {
  const [signer, setSigner] = useState<Signer | null>(null);
  const [otherNetwork, setOtherNetwork] = useState(false);
  const connecting = useTask(async () => {
    const { connect } = await import("@/lib/stellar/wallet.ts");
    setSigner(await connect());
  });
  useEffect(() => {
    let left = false;
    let stop = () => {};
    void import("@/lib/stellar/wallet.ts").then(({ follow }) => {
      if (left) return;
      stop = follow((selected, elsewhere) => {
        setSigner(selected);
        setOtherNetwork(elsewhere);
      });
    });
    return () => {
      left = true;
      stop();
    };
  }, []);
  return { signer, otherNetwork, connecting };
}

/** The account as this person sees it. It is read again when they change, and whenever `refresh` is called. */
function useAccount(contract: string, wasmHash: string, me: string | null) {
  const [state, setState] = useState<AccountState | null>(null);
  const person = useRef(me);
  person.current = me;
  const asked = useRef(0);
  const reading = useTask(async () => {
    const { readAccount } = await import("@/lib/evencut/read.ts");
    // Somebody may switch wallets or finish a payment while this reads. Then the answer is out of date.
    for (let current = -1; current !== asked.current; ) {
      current = asked.current;
      const answer = await readAccount(contract, wasmHash, person.current);
      if (current === asked.current) setState(answer);
    }
  });
  const { run } = reading;
  const refresh = useCallback(() => {
    asked.current += 1;
    run();
  }, [run]);
  useEffect(refresh, [refresh, me]);
  return { state, reading, refresh };
}

function walletLine(info: Info, me: string | null, otherNetwork: boolean): string {
  if (otherNetwork) return "Varial is on another network. Switch it to Test Net and this page will notice.";
  if (!me) {
    return "To act on this account, connect Varial (formerly Freighter). It asks once for each wallet, then this page follows the one you select.";
  }
  const follows = "Switch wallets in Varial and this page follows.";
  if (me !== info.founder && me !== info.partner) {
    return `You're using ${short(me)}, which isn't one of the two partners' wallets. ${follows}`;
  }
  return `You're using ${me === info.founder ? "the founder's" : "the other partner's"} wallet, ${short(me)}. ${follows}`;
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

const STATES: Record<State, string> = {
  [State.Pending]: "Waiting for the partner",
  [State.Active]: "Shared",
  [State.Offered]: "A price is named",
  [State.Settled]: "Settled, one owner",
};

/** The account at a glance: whose it is, what state it's in and what it holds. */
function Summary({ info, currency, name }: { info: Info; currency: Currency; name: (address: string) => string }) {
  const settled = info.state === State.Settled;
  const owner = !settled ? "both" : info.owner === info.founder ? "ana" : "ben";
  const facts = [
    ["State", STATES[info.state]],
    ["Currency", currency.kind === "unknown" ? "Not recognised" : currency.symbol],
    ["Time to answer an offer", windowText(info.answer_window)],
  ];
  return (
    <section className="overflow-hidden rounded-2xl bg-white" aria-label="Summary">
      <div className="field" data-owner={owner}>
        <div className="grid grid-cols-[1fr_4rem_1fr] items-center gap-2 p-3 sm:grid-cols-[1fr_9rem_1fr] sm:gap-4 sm:p-6">
          <Partner address={info.founder} name={name(info.founder)} role={settled && owner !== "ana" ? "No longer an owner" : "Owner"} />
          <Cake cut={info.state === State.Offered} slice={settled && info.backer !== null} className="w-full" />
          <Partner
            address={info.partner}
            name={name(info.partner)}
            role={settled ? (owner === "ben" ? "Owner" : "No longer an owner") : info.state === State.Pending ? "Not joined yet" : "Owner"}
          />
        </div>
      </div>
      <div className="p-5 sm:p-7">
        <Money info={info} symbol={currency.symbol} />
        <dl className="mt-4 grid gap-x-6 gap-y-3 border-t-2 border-line pt-4 sm:grid-cols-3">
          {facts.map(([label, fact]) => (
            <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-4 sm:block">
              <dt className="text-base text-soft">{label}</dt>
              <dd className="font-bold">{fact}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Partner({ address, name, role }: { address: string; name: string; role: string }) {
  return (
    <div className="rounded-xl bg-white px-3 py-2 text-sm leading-snug sm:px-4 sm:py-3 sm:text-base">
      <h2 className="text-base leading-tight tracking-normal sm:text-xl">{capital(name)}</h2>
      <p>{role}</p>
      <ExplorerLink to={{ account: address }}>{short(address)}</ExplorerLink>
    </div>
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
    <dl className="grid gap-2">
      {lines.map(([label, amount], index) =>
        index > 0 && amount === 0n ? null : (
          <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-6">
            <dt>{label}</dt>
            <dd className={`amount ${index === 0 ? "text-3xl" : "text-xl"}`}>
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
  return short(address);
}

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;
