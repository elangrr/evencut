"use client";

import { useId, useState } from "react";

const WORTH = 3_000;
const show = (amount: number) => amount.toLocaleString("en-US");

function outcome(price: number): { choice: "buy" | "sell" | "either"; text: string } {
  const gap = show(Math.abs(WORTH - price));
  if (price < WORTH) return { choice: "buy", text: `Ben buys. He pays ${gap} less than the half is worth to him.` };
  if (price > WORTH) return { choice: "sell", text: `Ben sells. He gets ${gap} more than the half is worth to him.` };
  return { choice: "either", text: "Ben is happy either way. Ana has found the fair price." };
}

/** Lets a visitor feel why naming an unfair price is a bad idea. Nothing here touches the network. */
export function PriceTry() {
  const [price, setPrice] = useState(2_000);
  const id = useId();
  const { choice, text } = outcome(price);
  const side = "flex flex-col gap-1 px-5 py-6 transition-opacity duration-300 sm:px-8 sm:py-8";
  return (
    <div className="overflow-hidden rounded-2xl bg-white">
      <div className="px-5 pt-6 pb-4 sm:px-8 sm:pt-8">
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
        <p aria-live="polite" className="min-h-[3.1em] font-bold sm:min-h-0">
          {text}
        </p>
      </div>
      <div className="field grid grid-cols-2">
        <p className={`${side} ${choice === "buy" ? "opacity-70" : ""}`}>
          If Ben sells, Ana pays him
          <span className="amount text-3xl">{show(price)}</span>
        </p>
        <p className={`${side} text-white ${choice === "sell" ? "opacity-70" : ""}`}>
          If Ben buys, he pays Ana
          <span className="amount text-3xl">{show(price)}</span>
        </p>
      </div>
    </div>
  );
}
