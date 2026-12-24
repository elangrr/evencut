// The picture of the account: who owns it, what is in it, and what each person has.
import { Cake } from "@/components/cake.tsx";
import type { Scene } from "@/lib/demo/scene.ts";
import { money } from "@/lib/money.ts";
import type { Place } from "./use-play.ts";

type Line = [label: string, amount: bigint];

const DOTS = { ana: "bg-ana", ben: "bg-ben", citra: "bg-citra", shop: "bg-ink" } as const;

function Plate({ who, name, lines }: { who: keyof typeof DOTS; name: string; lines: Line[] | null }) {
  return (
    <section className="rounded-xl bg-white px-3 py-1.5 text-ink sm:px-4 sm:py-3" aria-label={name}>
      <h3 className="flex items-center gap-2 text-base tracking-normal sm:text-lg">
        <span className={`size-3 flex-none rounded-full ${DOTS[who]}`} aria-hidden="true" />
        {name}
      </h3>
      {lines === null ? (
        <p className="text-sm text-soft">Not open yet</p>
      ) : (
        <dl className="text-sm leading-snug sm:text-base">
          {lines.map(([label, amount]) => (
            <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3">
              <dt className="text-soft">{label}</dt>
              <dd className="amount">{money(amount)}</dd>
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
  const citraIsHere = place === "backer" || place === "bought";
  const person = (who: "ana" | "ben" | "citra"): Line[] | null =>
    now && [["In hand", now.wallets[who]], ...some([["Set aside", now.aside[who]]])];
  const shop: Line[] | null = info
    ? [
        ["Cash", info.cash + info.unbooked],
        ...some([
          ["Ana's price, locked", info.locked],
          ["Citra's money, locked", info.pledged],
        ]),
      ]
    : null;

  return (
    <div className="field lg:sticky lg:top-0 lg:h-dvh" data-owner={owner}>
      <h2 className="sr-only">The account right now</h2>
      <div className="flex h-full flex-col justify-between gap-2 p-3 sm:gap-3 sm:p-6">
        <div className="grid grid-cols-2 items-start gap-6 sm:gap-10">
          <Plate who="ana" name="Ana" lines={person("ana")} />
          <Plate who="ben" name="You (Ben)" lines={person("ben")} />
        </div>
        <Cake
          cut={owner === "both" && place !== "seat"}
          slice={owner === "ben" && info?.backer !== null}
          className="mx-auto min-h-0 w-28 shrink sm:w-56 lg:w-[min(62%,56vh)]"
        />
        <div className={`mx-auto grid w-full max-w-xl gap-3 ${citraIsHere ? "grid-cols-2" : "max-w-72"}`}>
          <Plate who="shop" name="Shop account" lines={shop} />
          {citraIsHere && <Plate who="citra" name="Citra" lines={person("citra")} />}
        </div>
      </div>
    </div>
  );
}
