"use client";

import { type ReactNode, useEffect, useRef } from "react";

/** Opens and closes without JavaScript. With it, the menu also closes the way people expect. */
export function PhoneMenu({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      const box = menu.current;
      if (!box?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        if (box.contains(document.activeElement)) box.querySelector("summary")?.focus();
        box.open = false;
      } else if (!box.contains(event.target as Node) || (event.target as Element).closest("a")) {
        box.open = false;
      }
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details ref={menu} className="menu relative z-10 lg:hidden">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-white px-4 font-display font-bold text-ink">
        Menu
        <svg viewBox="0 0 12 8" className="menu-arrow w-3" aria-hidden="true">
          <path d="M1.5 1.5 6 6l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="absolute top-full right-0 mt-2 grid w-56 rounded-xl bg-white p-2 text-ink shadow-[0_12px_32px_-8px] shadow-ink/40">
        {children}
      </div>
    </details>
  );
}
