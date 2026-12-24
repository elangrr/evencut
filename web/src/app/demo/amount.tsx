import { useEffect, useRef, useState } from "react";
import { money, units } from "@/lib/money.ts";

const COUNT_MS = 700;

/** An amount that counts to its new value. Screen readers get only the value itself. */
export function Amount({ value }: { value: bigint }) {
  const [shown, setShown] = useState(value);
  // Where the count has got to, so a change halfway carries on from there.
  const at = useRef(value);
  useEffect(() => {
    const from = at.current;
    const show = (amount: bigint) => {
      at.current = amount;
      setShown(amount);
    };
    if (from === value) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return show(value);
    const began = performance.now();
    let frame = requestAnimationFrame(function count(now) {
      const time = Math.min(1, Math.max(0, now - began) / COUNT_MS);
      if (time === 1) return show(value);
      const part = BigInt(Math.round((1 - (1 - time) ** 4) * 1_000));
      const amount = from + ((value - from) * part) / 1_000n;
      show(amount - (amount % units(1)));
      frame = requestAnimationFrame(count);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <>
      <span aria-hidden="true">{money(shown)}</span>
      <span className="sr-only">{money(value)}</span>
    </>
  );
}
