"use client";

import { useEffect, useRef, useState } from "react";
import { Cake } from "./cake.tsx";

const RULES = [
  {
    title: "While you work together",
    text: "Customers pay into one shared account. Either partner can propose a payment, and it goes out only when the other approves.",
    picture: { owner: "both", cut: false, slice: false, says: "Two owners" },
  },
  {
    title: "When one of you wants out",
    text: "They name a price for half of the business and lock up that much money, so the offer is real. The cash in the account is split evenly at the same moment.",
    picture: { owner: "both", cut: true, slice: false, says: "A price is named" },
  },
  {
    title: "The other one answers",
    text: "Sell at that price, or buy at that price. If they stay silent until the time runs out, it counts as selling, so nobody can stall. That holds at any price, so agree on a long time to answer.",
    picture: { owner: "ben", cut: false, slice: false, says: "One owner, if they buy" },
  },
  {
    title: "If the buyer is short of money",
    text: "A backer can put in the rest. In return they get a share of the income that arrives in the account, paid first, up to a limit everyone agreed to.",
    picture: { owner: "ben", cut: false, slice: true, says: "A share for the backer" },
  },
  {
    title: "The split",
    text: "One transaction names the new owner, ends the other's access and sets aside what each person is owed. They collect it when they like.",
    picture: { owner: "ben", cut: false, slice: true, says: "Settled in one transaction" },
  },
] as const;

/** The steps, with a cake beside them that shows the step in the middle of the screen. */
export function HowItWorks() {
  const [step, setStep] = useState(0);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const items = [...(list.current?.children ?? [])];
    // The steps touch, so exactly one of them crosses this line at any time.
    const watcher = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) if (isIntersecting) setStep(items.indexOf(target));
      },
      { rootMargin: "-55% 0px -45% 0px" },
    );
    for (const item of items) watcher.observe(item);
    return () => watcher.disconnect();
  }, []);
  const { owner, cut, slice, says } = RULES[step]!.picture;

  return (
    <section id="how" className="bg-white lg:grid lg:grid-cols-2">
      <div className="field sticky top-0 z-10 h-36 lg:z-auto lg:h-svh" data-owner={owner} aria-hidden="true">
        <div className="flex h-full items-center justify-center gap-5 p-3 lg:flex-col lg:gap-10 lg:p-10">
          <Cake cut={cut} slice={slice} className="h-full max-w-[45%] lg:h-[min(60svh,34vw)] lg:max-w-none" />
          <p key={says} className="arrive rounded-xl bg-white px-4 py-2 font-display leading-tight font-bold max-lg:w-40 max-lg:text-center lg:text-xl">
            {says}
          </p>
        </div>
      </div>
      <div className="px-5 pt-12 pb-12 sm:px-10 lg:px-16 lg:pt-28 lg:pb-[20svh]">
        <h2 className="text-4xl sm:text-5xl">How the account works</h2>
        <ol ref={list} className="mt-4 lg:mt-0">
          {RULES.map(({ title, text }, index) => (
            <li key={title} className="flex flex-col justify-center py-5 lg:min-h-[44svh]">
              <h3 className={`text-2xl transition-colors duration-300 sm:text-3xl ${index === step ? "text-ben" : ""}`}>{title}</h3>
              <p className="mt-2 max-w-[54ch] lg:text-xl">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
