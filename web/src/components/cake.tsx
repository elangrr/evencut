// A cake seen from above, in two halves that can move apart.
const SIZE = 400;
const MIDDLE = SIZE / 2;

/** Rounded, so the server and the browser print the same path. */
const at = (radius: number, turn: number) => {
  const angle = turn * 2 * Math.PI - Math.PI / 2;
  const x = MIDDLE + radius * Math.cos(angle);
  const y = MIDDLE + radius * Math.sin(angle);
  return `${x.toFixed(1)} ${y.toFixed(1)}`;
};

function scallops(count: number, radius: number): string {
  const step = (2 * Math.PI * radius) / count;
  const arcs = Array.from(
    { length: count },
    (_, index) => `A${(step * 0.54).toFixed(1)} ${(step * 0.54).toFixed(1)} 0 0 1 ${at(radius, (index + 1) / count)}`,
  );
  return `M${at(radius, 0)}${arcs.join("")}Z`;
}

const EDGE = scallops(24, 164);
const SPRINKLES = Array.from({ length: 24 }, (_, index) => {
  const turn = (index + 0.5) / 24;
  const radius = 52 + ((index * 37) % 78);
  const lean = ((index * 29) % 16) / 100 - 0.08;
  return { from: at(radius, turn), to: at(radius + 13, turn + lean * (40 / radius)), color: index % 3 };
});
const COLORS = ["stroke-ana", "stroke-ben", "stroke-citra"];
/** A fifth of the cake: the share of income a backer gets in the demo. */
const FIFTH = `M${MIDDLE} ${MIDDLE}L${at(142, 0)}A142 142 0 0 1 ${at(142, 0.2)}Z`;

function Half({ side }: { side: "left" | "right" }) {
  const id = `cake-${side}`;
  return (
    <g className={`cake-half is-${side}`}>
      <clipPath id={id}>
        <rect x={side === "left" ? 0 : MIDDLE} y="0" width={MIDDLE} height={SIZE} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <path d={EDGE} className="fill-white" />
        <circle cx={MIDDLE} cy={MIDDLE} r="142" className="fill-ground" />
        {side === "right" && <path d={FIFTH} className="cake-slice fill-citra" />}
        {SPRINKLES.map(({ from, to, color }) => (
          <path key={from} d={`M${from}L${to}`} className={COLORS[color]} strokeWidth="6" strokeLinecap="round" />
        ))}
      </g>
    </g>
  );
}

type CakeProps = { cut: boolean; slice?: boolean; cutsItself?: boolean; className?: string };

export function Cake({ cut, slice = false, cutsItself = false, className = "" }: CakeProps) {
  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      aria-hidden="true"
      data-cut={cut}
      data-slice={slice}
      className={`cake ${cutsItself ? "cuts-itself" : ""} ${className}`}
    >
      <Half side="left" />
      <Half side="right" />
    </svg>
  );
}
