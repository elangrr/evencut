"use client";

import { useId, useState } from "react";

const WORTH = 3_000;
const show = (amount: number) => amount.toLocaleString("en-US");

/** `owner` is whoever ends up with the shop, which is what the colours mean everywhere on the site. */
function outcome(price: number): { owner: "ana" | "ben" | "both"; text: string } {
  const gap = show(Math.abs(WORTH - price));
  if (price < WORTH) return { owner: "ben", text: `Ben buys. He pays ${gap} less than the half is worth to him.` };
  if (price > WORTH) return { owner: "ana", text: `Ben sells. He gets ${gap} more than the half is worth to him.` };
  return { owner: "both", text: "Ben is happy either way. Ana has found the fair price." };
}

/** Lets a visitor feel why naming an unfair price is a bad idea. Nothing here touches the network. */
export function PriceTry() {
  const [price, setPrice] = useState(2_000);
  const id = useId();
  const { owner, text } = outcome(price);
  const side = "px-5 py-5 font-display text-xl leading-tight font-bold sm:px-8";
  return (
    <div className="overflow-hidden rounded-2xl bg-white">
      <div className="px-5 pt-6 pb-5 sm:px-8 sm:pt-8">
        <label htmlFor={id} className="flex flex-wrap items-baseline justify-between gap-x-6">
          <span>Ana's price for half the shop</span>
          <output htmlFor={id} className="amount text-4xl">
            {show(price)}
          </output>
        </label>
        <input
          id={id}
          type="range"
          min={500}
          max={5_500}
          step={250}
          value={price}
          onChange={(event) => setPrice(Number(event.target.value))}
        />
        <dl className="grid grid-cols-2 gap-x-4 border-b-2 border-line pb-4">
          <div>
            <dt className="text-base text-soft">If Ben sells, Ana pays him</dt>
            <dd className="amount text-2xl">{show(price)}</dd>
          </div>
          <div>
            <dt className="text-base text-soft">If Ben buys, he pays Ana</dt>
            <dd className="amount text-2xl">{show(price)}</dd>
          </div>
        </dl>
        <p aria-live="polite" className="mt-4 min-h-[3.1em] font-bold sm:min-h-0">
          {text}
        </p>
      </div>
      {/* Says the same as the line above, in colour. */}
      <div className="field" data-owner={owner} aria-hidden="true">
        <p className={`${side} ml-auto w-1/2 text-right text-white`}>Ben gets the shop</p>
        <div className="field-ana absolute inset-0">
          <p className={`${side} w-1/2`}>Ana gets the shop</p>
        </div>
      </div>
    </div>
  );
}
