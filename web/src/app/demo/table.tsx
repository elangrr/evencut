// The picture of the account: who owns it, what is in it, and what each person has.
import type { Ref } from "react";
import { Cake } from "@/components/cake.tsx";
import type { Scene } from "@/lib/demo/scene.ts";
import { Amount } from "./amount.tsx";
import { useRefusal } from "./refusal.ts";
import type { Place } from "./use-play.ts";

type Line = [label: string, amount: bigint];

const DOTS = { ana: "bg-ana", ben: "bg-ben", citra: "bg-citra", shop: "bg-ink" } as const;

function Plate({ who, name, lines, empty }: { who: keyof typeof DOTS; name: string; lines: Line[] | null; empty: string }) {
  return (
    <section className="rounded-xl bg-white px-2.5 py-1.5 text-ink sm:rounded-2xl sm:px-5 sm:py-4" aria-label={name} data-plate={who}>
      <h3 className="flex items-center gap-2 text-base leading-tight tracking-normal sm:text-xl">
        <span className={`size-3 flex-none rounded-full ${DOTS[who]}`} aria-hidden="true" />
        {name}
      </h3>
      {lines === null ? (
        <p className="text-sm text-soft">{empty}</p>
      ) : (
        <dl className="text-sm leading-snug sm:mt-1 sm:text-base">
          {lines.map(([label, amount]) => (
            <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3">
              <dt className="text-soft">{label}</dt>
              <dd className="amount sm:text-xl">
                <Amount value={amount} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

const some = (lines: Line[]) => lines.filter(([, amount]) => amount > 0n);

export function Table({ scene, place }: { scene: Scene; place: Place }) {
  const { now, people } = scene;
  const info = now?.info;
  const owner = !info?.owner ? "both" : info.owner === people?.ben ? "ben" : "ana";
  // Past the first step the account exists, so having no amounts means they are still being read.
  const empty = place === "seat" ? "Setting up" : "Reading";
  const citraIsHere = place === "backer" || place === "bought";
  const person = (who: "ana" | "ben" | "citra"): Line[] | null =>
    now && [["In hand", now.wallets[who]], ...some([["Set aside", now.aside[who]]])];
  const locked: Line[] = info ? some([["Ana locked", info.locked], ["Citra locked", info.pledged]]) : [];
  const cash = info ? info.cash + info.unbooked : 0n;
  // An empty cash line says something only when nothing else is in the account.
  const shop: Line[] | null = !info ? null : cash > 0n || locked.length === 0 ? [["Cash", cash], ...locked] : locked;

  const { stage, request } = useRefusal(scene.done);

  return (
    <div ref={stage} className="field lg:sticky lg:top-0 lg:h-dvh" data-owner={owner}>
      <h2 className="sr-only">The account right now</h2>
      <div className="grid h-full grid-cols-[1fr_4rem_1fr] content-between items-start gap-2 p-2.5 sm:grid-cols-[1fr_9rem_1fr] sm:p-6 lg:grid-cols-2 lg:grid-rows-[auto_minmax(0,1fr)_auto] lg:gap-x-10 lg:gap-y-4">
        <Plate who="ana" name="Ana" lines={person("ana")} empty={empty} />
        <Cake
          cut={owner === "both" && place !== "seat"}
          slice={owner === "ben" && info?.backer !== null}
          className="w-full self-center lg:col-span-2 lg:row-start-2 lg:mx-auto lg:h-full lg:w-[min(62%,56vh)]"
        />
        <Plate who="ben" name="You (Ben)" lines={person("ben")} empty={empty} />
        <div className={`col-span-3 mx-auto grid w-full max-w-xl gap-2 lg:col-span-2 lg:row-start-3 ${citraIsHere ? "grid-cols-2" : "max-w-72"}`}>
          <Plate who="shop" name="Shop account" lines={shop} empty={empty} />
          {citraIsHere && <Plate who="citra" name="Citra" lines={person("citra")} empty={empty} />}
        </div>
      </div>
      <Request ref={request} />
    </div>
  );
}

/** Ana's request for the 80. The text beside it says the same, so this is only for the eye. */
function Request({ ref }: { ref: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-10 flex items-center gap-2 rounded-full bg-ink px-3 py-1 text-white opacity-0 ring-2 ring-white sm:px-4 sm:py-1.5 sm:text-xl"
    >
      <span className="amount">80</span>
      <svg viewBox="0 0 16 16" className="size-4 opacity-0" data-cross>
        <path d="M3 3l10 10M13 3 3 13" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </div>
  );
}
