"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Play } from "@/lib/demo/play.ts";
import type { Scene } from "@/lib/demo/scene.ts";
import { money } from "@/lib/money.ts";
import { ExplorerLink } from "@/components/explorer-link.tsx";
import { Logo } from "@/components/logo.tsx";
import { Action, Problem, Waiting } from "@/components/task-ui.tsx";
import { Heading, Record, WhereYouAre } from "./parts.tsx";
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
      <header className="flex items-center justify-between gap-3 px-5 text-base max-[22rem]:px-3 sm:px-8 sm:py-2 lg:col-start-2 lg:px-12 lg:pt-5">
        <Logo markOnly />
        <p className="whitespace-nowrap text-soft max-sm:text-sm">Test money, no real value</p>
        <button type="button" onClick={again} className="min-h-11 font-bold whitespace-nowrap underline underline-offset-4">
          Start over
        </button>
      </header>
      <main className="order-2 grid content-start gap-8 px-5 pt-2.5 pb-12 max-sm:text-[1.0625rem] max-sm:leading-[1.45] sm:px-8 sm:pt-6 lg:order-none lg:col-start-2 lg:px-12 lg:pt-[6vh]">
        <div className="grid max-w-[34rem] gap-2.5 sm:gap-5">
          <WhereYouAre place={place} />
          <div key={place} className={`grid gap-2.5 sm:gap-5 ${first && place === "seat" ? "" : "arrive"}`}>
            {place === "seat" && <Seat {...props} first={first} />}
            {place === "offer" && <Offer {...props} />}
            {place === "backer" && <Backer {...props} />}
            {place === "bought" && <Bought {...props} />}
            {place === "sold" && <Sold {...props} />}
          </div>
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
  if (!done.has("joined")) return "Adding you as an owner";
  return "Ana is naming her price";
}

function Seat({ scene, play, goTo, first }: SceneProps & { first: boolean }) {
  const opening = useTask(async () => (await play()).open());
  const sitting = useTask(async () => (await play()).sit(), () => goTo("offer"));
  useEffect(opening.run, [opening.run]);
  const savings = scene.now && scene.now.info.cash + scene.now.info.unbooked;

  return (
    <>
      <Heading focus={!first}>You are Ben. You and Ana each own half of an online shop.</Heading>
      <p>
        Its money sits in one shared account, and neither of you can spend it alone.{" "}
        {savings ? `So far it holds ${money(savings)}.` : "It's being set up on the network right now."} Lately you
        don't agree on much, and Ana wants to settle who keeps the shop.
      </p>
      <Action task={sitting} busy={waitingFor(scene)}>
        Join the account as Ben
      </Action>
      <p role="status" className="min-h-[3.1em] text-base text-soft">
        {sitting.status === "working"
          ? "This is a real network, so each step takes about five seconds. Usually 10 to 20 in all."
          : "Nothing to install. Your key is made for this demo and stays in your browser."}
      </p>
      <Problem task={sitting.status === "idle" ? opening : sitting} />
    </>
  );
}

function Offer({ scene, play, goTo }: SceneProps) {
  const selling = useTask(async () => (await play()).sell(), () => goTo("sold"));
  const buying = useTask(async () => goTo("backer"));
  if (!scene.now) return <Waiting>Reading the account</Waiting>;
  const price = money(scene.now.info.price);
  const mine = money(scene.now.wallets.ben + scene.now.aside.ben);
  return (
    <>
      <Heading>Ana offers you {price} for your half.</Heading>
      <p>
        You think it's worth far more. But her price works both ways: you can buy her half for the same {price}. The
        account's cash has been split, so you have {mine}. If you want to buy, someone can help with the rest.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Action task={selling} busy="Selling" tone="is-ana" off={buying.status !== "idle"}>
          Sell my half for {price}
        </Action>
        <Action task={buying} busy="One moment" tone="is-ben" off={selling.status === "working"}>
          Buy her half for {price}
        </Action>
      </div>
      <p className="text-base text-soft">
        If you don't answer within an hour, that counts as selling. Ana had to lock up {price} to make the offer.
      </p>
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
      <p>
        She pays <b className="amount">1,500</b> now. In return she gets <b className="amount">20%</b> of what the shop
        earns here, until she has had <b className="amount">1,800</b>.
      </p>
      <div className="rounded-xl bg-citra px-4 py-2.5 text-base leading-snug sm:p-5 sm:text-lg">
        <h2 className="text-xl">Citra could lose money</h2>
        <p className="mt-1">
          She's paid only from money that arrives here, and nothing makes customers keep paying here. She also has to
          trust you: two owners working together could cheat her.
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
  // After a reload the payment is old news, so it isn't split again in front of the visitor.
  const [awaited] = useState(() => !scene.done.some(({ what }) => what === "shared"));
  const { now, refusal } = scene;
  const hashOf = (deed: string) => scene.done.find(({ what }) => what === deed)?.hash;
  const refused = hashOf("refused");

  return (
    <>
      <Heading>The shop is yours.</Heading>
      <p>
        Ana's access ended and her money was set aside for her, all in one transaction.
      </p>
      <section aria-live="polite" className="grid gap-2">
        <h2 className="text-2xl">A customer pays 100</h2>
        {paid && now ? (
          <>
            <p>Citra's share comes out first.</p>
            <Split citra={now.info.paid} ben={now.info.cash} isNew={awaited} />
          </>
        ) : (
          customer.status !== "failed" && <Waiting>{paid ? "Reading the account" : "Waiting for the payment to arrive"}</Waiting>
        )}
        <Problem task={customer} />
      </section>
      <section aria-live="polite" className="grid gap-2">
        <h2 className="text-2xl">Ana tries to take your 80</h2>
        {ana.status === "done" ? (
          <>
            <p>
              The network refused. Her signature no longer opens this account.{" "}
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
function Split({ citra, ben, isNew }: { citra: bigint; ben: bigint; isNew: boolean }) {
  const share = Number((citra * 1_000n) / (citra + ben || 1n)) / 10;
  return (
    <div className="relative">
      <dl className={`split flex gap-1.5 text-lg leading-snug ${isNew ? "is-new" : ""}`}>
        <div className="min-w-24 rounded-xl bg-citra px-3 py-2" style={{ flexBasis: `${share}%` }}>
          <dt>Citra</dt>
          <dd className="amount text-2xl">{money(citra)}</dd>
        </div>
        <div className="grow rounded-xl bg-ben px-3 py-2 text-white">
          <dt>You</dt>
          <dd className="amount text-2xl">{money(ben)}</dd>
        </div>
      </dl>
      {isNew && (
        <p className="split-whole amount pointer-events-none absolute inset-0 grid place-items-center rounded-xl bg-ink text-2xl text-white" aria-hidden="true">
          {money(citra + ben)}
        </p>
      )}
    </div>
  );
}

function Sold({ scene, again }: SceneProps) {
  if (!scene.now) return <Waiting>Reading the account</Waiting>;
  const { info, wallets } = scene.now;
  return (
    <>
      <Heading>You sold, and you hold {money(wallets.ben)}.</Heading>
      <p>
        That's {money(info.price)} for your half of the shop, plus your {money(wallets.ben - info.price)} share of the
        cash. Ana owns the shop now, and your access to its account has ended.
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
      <div className="flex flex-wrap gap-3">
        <button type="button" className="button" onClick={again}>
          {other}
        </button>
        <Link href="/#how" className="button is-quiet">
          How EvenCut works
        </Link>
      </div>
      <p className="text-base text-soft">
        That's the end of the story. EvenCut runs on Stellar's test network only and hasn't been audited. It covers the
        money in this account and nothing else the shop owns.
      </p>
    </div>
  );
}
