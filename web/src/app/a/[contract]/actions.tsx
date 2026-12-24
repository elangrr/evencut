"use client";

import { type ReactNode, useState } from "react";
import { Input } from "@/components/shell.tsx";
import { Action, Problem } from "@/components/task-ui.tsx";
import { useTask } from "@/components/use-task.ts";
import { type Args, type Method, type Pledge, State } from "@/lib/evencut/abi.ts";
import type { AccountState } from "@/lib/evencut/read.ts";
import { money, parseMoney } from "@/lib/money.ts";

type Mine = NonNullable<AccountState["mine"]>;
type Props = {
  contract: string;
  state: AccountState;
  mine: Mine;
  name: (address: string) => string;
  changed: () => void;
};

/** Everything the connected person can do right now, and nothing they can't. */
export function Actions({ contract, state, mine, name, changed }: Props) {
  const { info, symbol, payments } = state;
  const me = mine.address;
  const isPartner = me === info.founder || me === info.partner;
  const late = Date.now() / 1_000 > Number(info.deadline);
  const call = { contract, me, changed };
  const answering = info.state === State.Offered && !late;

  return (
    <div className="grid gap-4">
      {mine.owed > 0n && (
        <Call {...call} title={`${money(mine.owed)} ${symbol} is set aside for you`} label="Collect it" method="claim" args={() => ({ who: me })} />
      )}
      {info.state === State.Pending && me === info.partner && (
        <Call {...call} title="You've been invited to share this account" label="Join" method="join" args={() => ({})} />
      )}
      {info.state === State.Pending && me === info.founder && (
        <Panel title="Send your partner the link to this page">
          <p>They join by opening it with their own wallet.</p>
          {info.cash + info.unbooked > 0n && (
            <Send {...call} label="Take back the money paid in so far" method="reclaim" args={() => ({})} quiet />
          )}
        </Panel>
      )}

      {info.state === State.Active && isPartner && (
        <>
          {payments.map(({ id, proposer, to, amount }) => (
            <Panel key={id} title={`Payment of ${money(amount)} ${symbol} to ${name(to)}`}>
              <p className="text-base break-all text-soft">{to}</p>
              <p>Proposed by {name(proposer)}.</p>
              <div className="flex flex-wrap gap-3">
                {proposer !== me && <Send {...call} label="Approve and pay" method="approve" args={() => ({ by: me, id })} />}
                <Send {...call} label="Cancel it" method="cancel_payment" args={() => ({ by: me, id })} quiet />
              </div>
            </Panel>
          ))}
          <Propose {...call} />
          <Offer {...call} symbol={symbol} />
        </>
      )}

      {answering && isPartner && me !== info.offerer && <Answer {...call} state={state} />}
      {answering && me === info.offerer && <p>Your price is locked in. Now it's up to your partner.</p>}
      {answering && !isPartner && !mine.pledge && <PledgeForm {...call} />}
      {answering && mine.pledge && <p>Your {money(mine.pledge.amount)} {symbol} stays pledged until the offer ends.</p>}
      {info.state === State.Offered && late && (
        <Call {...call} title="The time to answer has run out" label="End it as a sale" method="expire" args={() => ({})} />
      )}

      {info.state === State.Settled && mine.pledge && (
        <Call {...call} title={`Your pledge of ${money(mine.pledge.amount)} ${symbol} wasn't used`} label="Take it back" method="unpledge" args={() => ({ backer: me })} />
      )}
      {info.state === State.Settled && me === info.owner && <Withdraw {...call} />}
      {info.unbooked > 0n && info.state !== State.Pending && (
        <Call {...call} title={`${money(info.unbooked)} ${symbol} of new income has arrived`} label="Count it" method="sync" args={() => ({})} />
      )}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid justify-items-start gap-3 rounded-xl bg-white p-5 *:max-w-full">
      <h2 className="text-2xl">{title}</h2>
      {children}
    </section>
  );
}

type CallBase = { contract: string; me: string; changed: () => void };
type SendProps<M extends Method> = CallBase & {
  label: string;
  method: M;
  /** Read when the button is pressed. It throws a message for the person if the form isn't right. */
  args: () => Args<M> | Promise<Args<M>>;
  quiet?: boolean;
};

function Send<M extends Method>({ contract, me, changed, label, method, args, quiet = false }: SendProps<M>) {
  const task = useTask(async () => {
    const { actOn } = await import("@/lib/evencut/read.ts");
    await actOn(contract, me, method, await args());
  }, changed);
  return (
    <div className="grid justify-items-start gap-3">
      <Action task={task} busy="Waiting for Freighter and the network" tone={quiet ? "is-quiet" : ""}>
        {label}
      </Action>
      <Problem task={task} />
    </div>
  );
}

function Call<M extends Method>({ title, ...send }: SendProps<M> & { title: string }) {
  return (
    <Panel title={title}>
      <Send {...send} />
    </Panel>
  );
}

async function invalid(message: string): Promise<never> {
  const { DemoError } = await import("@/lib/demo/visitor.ts");
  throw new DemoError({ code: "invalid", message });
}

const amountIn = async (text: string) => parseMoney(text) ?? (await invalid("Enter an amount above zero, such as 250 or 99.50."));

async function addressIn(text: string): Promise<string> {
  const { StrKey } = await import("@stellar/stellar-sdk/base");
  const address = text.trim();
  if (StrKey.isValidEd25519PublicKey(address) || StrKey.isValidContract(address)) return address;
  return invalid("That address doesn't look right. It should start with G or C.");
}

/** Reads a percentage such as "12.5" as hundredths of a percent. */
async function shareIn(text: string): Promise<number> {
  const share = Math.round(Number(text) * 100);
  return share >= 1 && share <= 10_000 ? share : invalid("The share must be between 0.01 and 100 percent.");
}

function Propose(call: CallBase) {
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  return (
    <Panel title="Propose a payment">
      <p>Nothing leaves until your partner approves.</p>
      <Input label="Pay to" value={to} onChange={setTo} />
      <Input label="Amount" value={amount} onChange={setAmount} inputMode="decimal" />
      <Send
        {...call}
        label="Propose it"
        method="propose"
        args={async () => ({ by: call.me, to: await addressIn(to), amount: await amountIn(amount) })}
      />
    </Panel>
  );
}

function Offer({ symbol, ...call }: CallBase & { symbol: string }) {
  const [price, setPrice] = useState("");
  return (
    <Panel title="Name a price for half">
      <p>
        Your partner can sell you their half at this price, or buy yours at it. The money is locked straight away, the
        shared cash is split, and you can't take the offer back.
      </p>
      <Input label={`Price in ${symbol}`} value={price} onChange={setPrice} inputMode="decimal" />
      <Send
        {...call}
        label="Make the offer"
        method="offer"
        args={async () => ({ by: call.me, price: await amountIn(price) })}
      />
    </Panel>
  );
}

function Answer({ state, ...call }: CallBase & { state: AccountState }) {
  const { info, symbol } = state;
  const price = `${money(info.price)} ${symbol}`;
  const [backer, setBacker] = useState("");
  const [found, setFound] = useState<(Pledge & { backer: string }) | null>(null);
  const looking = useTask(async () => {
    const { readPledge } = await import("@/lib/evencut/read.ts");
    const address = await addressIn(backer);
    const pledge = await readPledge(call.contract, address);
    setFound(pledge ? { ...pledge, backer: address } : await invalid("This person hasn't pledged anything here."));
  });
  return (
    <Panel title={`Sell or buy at ${price}`}>
      <div className="flex flex-wrap gap-3">
        <Send {...call} label={`Sell my half for ${price}`} method="sell" args={() => ({})} />
        <Send {...call} label={`Buy the other half for ${price}`} method="buy" args={() => ({ terms: null })} />
      </div>
      <h3 className="mt-3 text-xl">Buy with a backer</h3>
      <Input label="Backer's address" value={backer} onChange={setBacker} />
      <Action task={looking} busy="Looking" tone="">
        Show their terms
      </Action>
      <Problem task={looking} />
      {found && (
        <>
          <p>
            They put in {money(found.amount)} {symbol}. They get {found.share_bps / 100}% of the income that arrives
            here, until they have had {money(found.cap)} {symbol}.
          </p>
          <Send {...call} label="Accept and buy" method="buy" args={() => ({ terms: found })} />
        </>
      )}
    </Panel>
  );
}

function PledgeForm(call: CallBase) {
  const [amount, setAmount] = useState("");
  const [share, setShare] = useState("");
  const [cap, setCap] = useState("");
  return (
    <Panel title="Back the partner who has to answer">
      <div className="rounded-xl bg-citra p-4">
        <p>
          <strong>You could lose this money.</strong> You're paid first, but only from income that arrives in this
          account. Nothing makes customers keep paying here. Your money is locked until the offer ends, and you get it
          back if it isn't used.
        </p>
      </div>
      <Input label="You put in" value={amount} onChange={setAmount} inputMode="decimal" />
      <Input label="Your share of income, in percent" value={share} onChange={setShare} inputMode="decimal" />
      <Input label="Most you can receive in all" value={cap} onChange={setCap} inputMode="decimal" />
      <Send
        {...call}
        label="Pledge the money"
        method="pledge"
        args={async () => ({
          backer: call.me,
          amount: await amountIn(amount),
          share_bps: await shareIn(share),
          cap: await amountIn(cap),
        })}
      />
    </Panel>
  );
}

function Withdraw(call: CallBase) {
  const [to, setTo] = useState(call.me);
  const [amount, setAmount] = useState("");
  return (
    <Panel title="Take money out">
      <Input label="Send to" value={to} onChange={setTo} />
      <Input label="Amount" value={amount} onChange={setAmount} inputMode="decimal" />
      <Send
        {...call}
        label="Withdraw"
        method="withdraw"
        args={async () => ({ to: await addressIn(to), amount: await amountIn(amount) })}
      />
    </Panel>
  );
}
