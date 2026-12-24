import { type ReactNode, useEffect, useRef } from "react";
import { ExplorerLink } from "@/components/explorer-link.tsx";
import type { Scene } from "@/lib/demo/scene.ts";
import type { Deed } from "@/lib/demo/story.ts";
import type { Place } from "./use-play.ts";

/** Moves focus to the new heading, so keyboard and screen reader users follow the story. */
export function Heading({ children, focus = true }: { children: ReactNode; focus?: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) heading.current?.focus({ preventScroll: true });
  }, [focus]);
  return (
    <h1 ref={heading} tabIndex={-1} className="text-[clamp(1.8rem,1.2rem+2.4vw,3.25rem)] outline-none focus-visible:shadow-none">
      {children}
    </h1>
  );
}

const STAGES = ["Join", "Answer", "Outcome"];
/** Buying takes one screen more than selling. Both of its screens are part of Ben's answer. */
const STAGE_OF: Record<Place, number> = { seat: 0, offer: 1, backer: 1, bought: 2, sold: 2 };

export function WhereYouAre({ place }: { place: Place }) {
  const here = STAGE_OF[place];
  return (
    <ol className="flex gap-2 text-sm leading-tight sm:text-base" aria-label="Where you are">
      {STAGES.map((stage, index) => (
        <li
          key={stage}
          aria-current={index === here ? "step" : undefined}
          className={`flex-1 border-t-4 pt-1 transition-colors duration-300 ${index <= here ? "border-ben" : "border-line"} ${index === here ? "font-bold" : "text-soft"}`}
        >
          {stage}
          {index < here && <span className="sr-only"> (done)</span>}
        </li>
      ))}
    </ol>
  );
}

const DEEDS: Record<Deed, string> = {
  accounts: "Accounts made for you, Ana, Citra and a customer",
  opened: "Ana opened the shop's account",
  savings: "Customers paid in 1,000",
  joined: "You joined as the other owner",
  offered: "Ana offered 2,000 and locked the money",
  pledged: "Citra put in 1,500",
  collected: "You collected what was set aside for you",
  bought: "You bought Ana's half",
  sold: "You sold your half",
  refused: "Ana tried to take out 80 and was refused",
  paid: "A customer paid 100",
  shared: "The account shared out the payment",
};

export function Record({ scene }: { scene: Scene }) {
  if (scene.done.length === 0) return null;
  return (
    <section aria-label="On the network so far" className="border-t-2 border-line pt-5 text-base">
      <h2 className="text-lg">On the network so far</h2>
      <p className="mt-1 text-soft">Each line is a real transaction on Stellar's test network. Open one to check it.</p>
      <ol className="mt-3 grid gap-1.5">
        {scene.done.map(({ what, hash }) => (
          <li key={what} className="flex gap-2">
            <Tick />
            <span>
              {hash ? (
                <ExplorerLink to={{ tx: hash }}>{DEEDS[what]}</ExplorerLink>
              ) : scene.contract ? (
                <ExplorerLink to={{ contract: scene.contract }}>{DEEDS[what]}</ExplorerLink>
              ) : (
                DEEDS[what]
              )}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Tick() {
  return (
    <svg viewBox="0 0 20 20" className="tick mt-1 size-5 flex-none" aria-hidden="true">
      <path d="M4 10.5l4 4 8-9" pathLength="1" fill="none" stroke="var(--color-ben)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
