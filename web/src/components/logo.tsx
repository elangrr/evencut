import Link from "next/link";

type Props = {
  /** On the yellow half the mark is ink and white, because its own yellow would vanish. */
  onYellow?: boolean;
  /** Narrow phones have room for the mark alone. The name is still read out. */
  markOnly?: boolean;
};

export function Logo({ onYellow = false, markOnly = false }: Props) {
  const [left, right] = onYellow ? ["fill-ink", "fill-white"] : ["fill-ana", "fill-ben"];
  return (
    <Link href="/" className="flex min-h-11 items-center gap-2.5 font-display text-2xl font-extrabold tracking-tight no-underline">
      <svg viewBox="0 0 32 32" className="size-7 flex-none" aria-hidden="true">
        <path className={left} d="M14 2a14 14 0 0 0 0 28z" />
        <path className={right} d="M18 2a14 14 0 0 1 0 28z" />
      </svg>
      <span className={markOnly ? "max-sm:sr-only" : ""}>EvenCut</span>
    </Link>
  );
}
