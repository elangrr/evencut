import { useEffect, useRef } from "react";
import type { Done } from "@/lib/demo/story.ts";

const has = (done: Done[], deed: Done["what"]) => done.some(({ what }) => what === deed);

/**
 * Moves Ana's request to the account's edge, where it stops and is turned away.
 * It starts only when the refusal is on the ledger, and never for one that a reload brought back.
 */
export function useRefusal(done: Done[]) {
  const stage = useRef<HTMLDivElement>(null);
  const request = useRef<HTMLDivElement>(null);
  const before = useRef(done);
  useEffect(() => {
    const earlier = before.current;
    before.current = done;
    if (has(earlier, "shared") && !has(earlier, "refused") && has(done, "refused")) {
      if (stage.current && request.current) turnAway(stage.current, request.current);
    }
  }, [done]);
  return { stage, request };
}

function turnAway(stage: HTMLElement, request: HTMLElement): void {
  const plate = (who: string) => stage.querySelector(`[data-plate="${who}"]`);
  const [ana, shop] = [plate("ana"), plate("shop")];
  if (!ana || !shop) return;
  const [frame, from, to] = [stage, ana, shop].map((element) => element.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect];
  const { offsetWidth: width, offsetHeight: height } = request;
  const place = (x: number, y: number) => `translate(${x - frame.left - width / 2}px, ${y - frame.top - height / 2}px)`;
  const startX = from.left + from.width / 2;
  const start = place(startX, from.top + height / 2);
  const edgeX = Math.min(Math.max(startX, to.left + width), to.right - width);
  const edgeY = to.top - height / 2;
  const edge = place(edgeX, edgeY);
  const back = place(edgeX + (startX - edgeX) * 0.4, edgeY + (from.top + height / 2 - edgeY) * 0.4);

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const timing = { duration: 1_700 };
  const [ink, stop] = ["#10241c", "#a3210f"];
  request.animate(
    [
      { offset: 0, opacity: 0, transform: still ? edge : start, background: ink },
      { offset: 0.1, opacity: 1, transform: still ? edge : start, background: ink, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
      { offset: 0.4, opacity: 1, transform: edge, background: ink },
      { offset: 0.46, opacity: 1, transform: edge, background: stop },
      { offset: 0.62, opacity: 1, transform: edge, background: stop, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
      { offset: 0.86, opacity: 1, transform: still ? edge : back, background: stop },
      { offset: 1, opacity: 0, transform: still ? edge : back, background: stop },
    ],
    timing,
  );
  const shut = [
    { offset: 0.4, boxShadow: "0 0 0 0 #a3210f" },
    { offset: 0.46, boxShadow: "0 0 0 4px #a3210f" },
    { offset: 0.8, boxShadow: "0 0 0 4px #a3210f" },
    { offset: 1, boxShadow: "0 0 0 0 #a3210f" },
  ];
  shop.animate([{ offset: 0, boxShadow: "0 0 0 0 #a3210f" }, ...shut], timing);
  request.querySelector("[data-cross]")?.animate(
    [{ offset: 0, opacity: 0 }, { offset: 0.4, opacity: 0 }, { offset: 0.46, opacity: 1 }, { offset: 1, opacity: 1 }],
    timing,
  );
}
