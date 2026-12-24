// A cake seen from above, in two halves that can move apart. It is decorated in
// twenty equal portions, so neither the cut nor the backer's fifth runs through a decoration.
import { useId } from "react";

const SIZE = 400;
const MIDDLE = SIZE / 2;
const PORTIONS = 20;
/** The share of income a backer gets in the demo. */
const FIFTH = 0.2;

/** Rounded, so the server and the browser print the same path. */
const at = (radius: number, turn: number) => {
  const angle = turn * 2 * Math.PI - Math.PI / 2;
  const x = MIDDLE + radius * Math.cos(angle);
  const y = MIDDLE + radius * Math.sin(angle);
  return `${x.toFixed(1)} ${y.toFixed(1)}`;
};

const middles = Array.from({ length: PORTIONS }, (_, index) => (index + 0.5) / PORTIONS);

function scallops(radius: number, bulge: number): string {
  const size = ((2 * Math.PI * radius) / PORTIONS) * bulge;
  const arcs = middles.map((_, index) => `A${size.toFixed(1)} ${size.toFixed(1)} 0 0 1 ${at(radius, (index + 1) / PORTIONS)}`);
  return `M${at(radius, 0)}${arcs.join("")}Z`;
}

const CREAM = scallops(160, 0.53);
/** How far the side of the cake shows below its top. */
const HEIGHT = 13;

/** A piece like a slice of pie, reaching past the edge of the cake. */
const wedge = (from: number, to: number) =>
  `M${MIDDLE} ${MIDDLE}L${at(240, from)}A240 240 0 0 1 ${at(240, to)}Z`;

// Neighbours overlap by a hair, or the background would show through the joins of a whole cake.
const PIECES = {
  left: `M${MIDDLE + 0.6} -40H-40V${SIZE + 40}H${MIDDLE + 0.6}Z`,
  right: wedge(FIFTH, 0.5),
  slice: wedge(0, FIFTH + 0.0015),
};

function Piece({ part }: { part: keyof typeof PIECES }) {
  const id = useId();
  return (
    <>
      <clipPath id={id}>
        <path d={PIECES[part]} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <path d={CREAM} className="fill-line" transform={`translate(0 ${HEIGHT})`} />
        <path d={CREAM} className="fill-white" />
        <circle cx={MIDDLE} cy={MIDDLE} r="147" className="cake-top" />
        {middles.map((turn) => {
          const [x, y] = at(122, turn).split(" ");
          return (
            <g key={turn}>
              <circle cx={x} cy={y} r="18" className="fill-white stroke-line" strokeWidth="1.5" />
              <circle cx={x} cy={y} r="8.5" className="cake-berry" />
            </g>
          );
        })}
      </g>
    </>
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
      <g className="cake-half is-left">
        <Piece part="left" />
      </g>
      <g className="cake-half is-right">
        <Piece part="right" />
        <g className="cake-slice">
          <Piece part="slice" />
        </g>
      </g>
    </svg>
  );
}
