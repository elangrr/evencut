import Link from "next/link";
import type { ReactNode } from "react";

/** The frame around the pages that use a real wallet. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-5 pb-16 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-x-6 py-4 text-base">
        <Link href="/" className="py-1 font-display text-xl font-extrabold no-underline">
          EvenCut
        </Link>
        <p className="text-soft">Testnet only. Not audited.</p>
      </header>
      <main className="grid gap-6 pt-6">{children}</main>
    </div>
  );
}

type InputProps = {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  inputMode?: "decimal" | "text";
};

export function Input({ label, hint, value, onChange, inputMode = "text" }: InputProps) {
  return (
    <label className="grid gap-1">
      <span className="font-bold">{label}</span>
      {hint && <span className="text-base text-soft">{hint}</span>}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inputMode={inputMode}
        autoComplete="off"
        spellCheck={false}
        className="min-h-12 w-full rounded-lg border-2 border-soft bg-white px-3 caret-ben"
      />
    </label>
  );
}
