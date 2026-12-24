"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Play } from "@/lib/demo/play.ts";
import type { Scene } from "@/lib/demo/scene.ts";
import { money } from "@/lib/money.ts";
import { ExplorerLink } from "@/components/explorer-link.tsx";
import { Action, Problem, Waiting } from "@/components/task-ui.tsx";
import { Heading, Record } from "./parts.tsx";
import { Table } from "./table.tsx";
import { forgetPlay, type Place, usePlay } from "./use-play.ts";
import { useTask } from "@/components/use-task.ts";

export function Demo() {
  const [round, setRound] = useState(0);
  const again = () => {
    forgetPlay();
    setRound(round + 1);
  };
  return <Round key={round} first={round === 0} again={again} />;
}

type SceneProps = { scene: Scene; play: () => Promise<Play>; goTo: (place: Place) => void; again: () => void };

function Round({ first, again }: { first: boolean; again: () => void }) {
  const { scene, place, goTo, play } = usePlay();
  const props = { scene, play, goTo, again };
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[11fr_9fr] lg:grid-rows-[auto_1fr]">
      <header className="flex items-center justify-between gap-4 px-5 py-2 text-base sm:px-8 lg:col-start-2 lg:px-12 lg:pt-6">
        <Link href="/" className="py-1 font-display text-xl font-extrabold no-underline">
          EvenCut
        </Link>
        <p className="text-soft max-sm:text-sm">Test money, no real value</p>
        <button type="button" onClick={again} className="py-1 font-bold underline underline-offset-4">
          Start over
        </button>
      </header>
      <main className="order-2 grid content-start gap-8 px-5 pt-6 pb-12 sm:px-8 lg:order-none lg:col-start-2 lg:px-12 lg:pt-[8vh]">
        <div className="grid max-w-[34rem] gap-5">
          {place === "seat" && <Seat {...props} first={first} />}
          {place === "offer" && <Offer {...props} />}
          {place === "backer" && <Backer {...props} />}
          {place === "bought" && <Bought {...props} />}
          {place === "sold" && <Sold {...props} />}
        </div>
        <div className="max-w-[34rem]">
          <Record scene={scene} />
        </div>
      </main>
      <aside className="order-1 lg:order-none lg:col-start-1 lg:row-span-2 lg:row-start-1" aria-label="The account">
        <Table scene={scene} place={place} />
      </aside>
    </div>
  );
}

/** What is happening on the network while the visitor waits, from what has already landed. */
function waitingFor(scene: Scene): string {
  const done = new Set(scene.done.map(({ what }) => what));
  if (!done.has("accounts")) return "Making accounts for you and Ana";
  if (!done.has("opened")) return "Ana is opening the shop's account";
  if (!done.has("joined")) return "Adding you as the other owner";
  return "Ana is naming her price";
}

function Seat({ scene, play, goTo, first }: SceneProps & { first: boolean }) {
  const opening = useTask(async () => (await play()).open());
  const sitting = useTask(async () => (await play()).sit(), () => goTo("offer"));
  useEffect(opening.run, [opening.run]);

  return (
    <>
      <Heading focus={!first}>You are Ben. You and Ana each own half of an online shop.</Heading>
      <p>
        The shop's money sits in one shared account. Neither of you can spend it without the other. So far it holds
        1,000.
      </p>
      <p>Lately you don't agree on much, and Ana wants to settle who keeps the shop.</p>
      <Action task={sitting} busy={waitingFor(scene)}>
        Join the account as Ben
      </Action>
      <p role="status" className="min-h-[3.1em] text-base text-soft">
        {sitting.status === "working"
          ? "This is running on a real network, which takes about five seconds per step. Usually 10 to 20 seconds in all."
          : "Nothing to install. This page makes a throwaway key for you, and it stays in your browser."}
      </p>
      <Problem task={sitting.status === "idle" ? opening : sitting} />
    </>
  );
}

function Offer({ scene, play, goTo }: SceneProps) {
  const selling = useTask(async () => (await play()).sell(), () => goTo("sold"));
  const buying = useTask(async () => goTo("backer"));
  const price = scene.now ? money(scene.now.info.price) : "2,000";
  return (
    <>
      <Heading>Ana offers you {price} for your half.</Heading>
      <p>
        You think it's worth far more. But her price works both ways: sell her your half for {price}, or buy her half
        for the same {price}.
      </p>
      <p>
        Ana had to lock up {price} to make the offer. The cash in the account was split when she did, 500 each. If you
        don't answer within an hour, that counts as selling.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Action task={selling} busy="Selling your half" tone="is-ana" off={buying.status !== "idle"}>
          Sell my half for {price}
        </Action>
        <Action task={buying} busy="One moment" tone="is-ben" off={selling.status === "working"}>
          Buy her half for {price}
        </Action>
      </div>
      <p className="text-base text-soft">You only have 500. If you want to buy, someone is ready to help with the rest.</p>
      <Problem task={selling} />
    </>
  );
}

function Backer({ scene, play, goTo }: SceneProps) {
  const meeting = useTask(async () => (await play()).meetCitra());
  const buying = useTask(async () => (await play()).buy(), () => goTo("bought"));
  useEffect(meeting.run, [meeting.run]);
  const ready = meeting.status === "done";

  return (
    <>
      <Heading>You're 1,500 short. Citra will put it in.</Heading>
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-5 gap-y-2 rounded-xl bg-white p-5">
        <dt>She pays now</dt>
        <dd className="amount text-2xl">1,500</dd>
        <dt>She gets</dt>
        <dd>
          <span className="amount text-2xl">20%</span> of what the shop earns here
        </dd>
        <dt>Until she has had</dt>
        <dd>
          <span className="amount text-2xl">1,800</span>, and then it stops
        </dd>
      </dl>
      <div className="rounded-xl bg-citra p-5">
        <h2 className="text-xl">Citra could lose money</h2>
        <p className="mt-1">
          She is paid first, but only from money that arrives in this account. Nothing makes customers keep paying here.
          If they pay somewhere else, she gets none of it.
        </p>
      </div>
      {ready || buying.status === "working" ? (
        <Action task={buying} busy="Buying Ana's half" tone="is-ben">
          Accept and buy Ana's half
        </Action>
      ) : (
        meeting.status !== "failed" && (
          <div role="status">
            <Waiting>{scene.done.some(({ what }) => what === "pledged") ? "Checking the account" : "Citra is putting in her money"}</Waiting>
          </div>
        )
      )}
      <Problem task={meeting.status === "failed" ? meeting : buying} />
    </>
  );
}

function Bought({ scene, play, again }: SceneProps) {
  const ana = useTask(async () => (await play()).anaTries());
  const customer = useTask(async () => (await play()).customerPays());
  const paid = customer.status === "done";
  useEffect(customer.run, [customer.run]);
  useEffect(() => {
    if (paid) ana.run();
  }, [paid, ana.run]);
  const { now, refusal } = scene;
  const hashOf = (deed: string) => scene.done.find(({ what }) => what === deed)?.hash;
  const refused = hashOf("refused");

  return (
    <>
      <Heading>The shop is yours.</Heading>
      <p>
        One transaction did all of it. Ana's access ended, you became the only owner, and the price was set aside for
        her along with the 2,000 she had locked up. She can collect it whenever she likes.
      </p>
      <section aria-live="polite" className="grid gap-2">
        <h2 className="text-2xl">A customer pays 100</h2>
        {paid && now ? (
          <>
            <p>Citra's share was set aside first. The rest is yours.</p>
            <Split citra={now.info.paid} ben={now.info.cash} />
          </>
        ) : (
          customer.status !== "failed" && <Waiting>Waiting for the payment to arrive</Waiting>
        )}
        <Problem task={customer} />
      </section>
      <section aria-live="polite" className="grid gap-2">
        <h2 className="text-2xl">Ana tries to take your 80</h2>
        {ana.status === "done" ? (
          <>
            <p>
              The network refused. She signed the request herself, and her signature no longer opens this account.{" "}
              {refused && <ExplorerLink to={{ tx: refused }}>See the refused transaction</ExplorerLink>}
            </p>
            {refusal && (
              <p className="text-base text-soft">
                The network's own words: <code className="break-words">{refusal}</code>
              </p>
            )}
          </>
        ) : (
          ana.status !== "failed" && <Waiting>{paid ? "Sending her request to the network" : "She waits for the payment first"}</Waiting>
        )}
        <Problem task={ana} />
      </section>
      {ana.status === "done" && <TheEnd again={again} other="Play again and sell" />}
    </>
  );
}

/** The payment, drawn to scale from the amounts on the ledger. */
function Split({ citra, ben }: { citra: bigint; ben: bigint }) {
  const share = Number((citra * 1_000n) / (citra + ben || 1n)) / 10;
  return (
    <dl className="flex overflow-hidden rounded-xl text-lg">
      <div className="min-w-24 bg-citra px-3 py-2" style={{ flexBasis: `${share}%` }}>
        <dt>Citra</dt>
        <dd className="amount text-2xl">{money(citra)}</dd>
      </div>
      <div className="grow bg-ben px-3 py-2 text-white">
        <dt>You</dt>
        <dd className="amount text-2xl">{money(ben)}</dd>
      </div>
    </dl>
  );
}

function Sold({ scene, again }: SceneProps) {
  const total = scene.now ? money(scene.now.wallets.ben) : null;
  return (
    <>
      <Heading>{total ? `You sold, and you hold ${total}.` : "You sold your half."}</Heading>
      <p>
        That's 2,000 for your half of the shop, plus your 500 share of the cash. Ana owns the shop now, and your access
        to its account has ended.
      </p>
      <p>
        Ana named the price without knowing which way you would go. Had she gone too low, you could have bought her out
        at that same price.
      </p>
      <TheEnd again={again} other="Play again and buy" />
    </>
  );
}

function TheEnd({ again, other }: { again: () => void; other: string }) {
  return (
    <div className="grid gap-3 pt-2">
      <p>
        That's the end of the story. EvenCut runs on Stellar's test network only and hasn't been audited. It covers the
        money in this account and nothing else the shop owns.
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="button" onClick={again}>
          {other}
        </button>
        <Link href="/#how" className="button is-quiet">
          How EvenCut works
        </Link>
      </div>
    </div>
  );
}
