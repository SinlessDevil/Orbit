// Decorative Orbit lighting drawn as SVG: orbits whose brightness and color
// change along the path, stars that sit on them and local bloom around the
// bright points. Purely visual (aria-hidden, no pointer events); colors come
// from CSS classes in styles/02-orbits.css.
import { useId } from "react";

/** Point on a circle, angle in degrees (0 = right, -90 = top). */
function onCircle(cx: number, cy: number, r: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

/** Arc of a circle as an SVG path, from one angle to another (clockwise). */
function arcPath(cx: number, cy: number, r: number, from: number, to: number) {
  const a = onCircle(cx, cy, r, from);
  const b = onCircle(cx, cy, r, to);
  const large = Math.abs(to - from) > 180 ? 1 : 0;
  return `M ${a.x} ${a.y} A ${r} ${r} 0 ${large} 1 ${b.x} ${b.y}`;
}

/** Star with a small bloom; `tone` picks the color class. */
export function OrbitStar({
  x,
  y,
  size = 2.4,
  tone = "violet",
  glow = 26,
  bloomId,
}: {
  x: number;
  y: number;
  size?: number;
  tone?: "violet" | "mint" | "white";
  glow?: number;
  bloomId: string;
}) {
  return (
    <g className={"orbit-star-svg tone-" + tone}>
      <circle cx={x} cy={y} r={glow} fill={`url(#${bloomId}-${tone})`} />
      <circle cx={x} cy={y} r={size} className="star-core" />
    </g>
  );
}

/** Radial bloom gradients shared by stars of the same SVG. */
export function BloomDefs({ id }: { id: string }) {
  return (
    <>
      {(["violet", "mint", "white"] as const).map((tone) => (
        <radialGradient key={tone} id={`${id}-${tone}`}>
          <stop offset="0" className={"bloom-in tone-" + tone} />
          <stop offset="0.35" className={"bloom-mid tone-" + tone} />
          <stop offset="1" className="bloom-out" />
        </radialGradient>
      ))}
    </>
  );
}

/** Background of the main area: a large orbit at the top (mint fading into
 *  violet) and a violet one in the bottom right with a star on it. */
/** Decorative orbits behind a section. Worlds draw their own space below the
 *  header, so they take only the top arc (`lower={false}`). */
export function OrbitBackdrop({ lower = true }: { lower?: boolean }) {
  const id = useId().replace(/:/g, "");
  // Top orbit, relative to a point at 49% of the width (reference geometry).
  const top = { cx: 0, cy: 505, r: 475 };
  const topStar = onCircle(top.cx, top.cy, top.r, -59);
  // Bottom-right orbit, relative to the bottom-right corner.
  const low = { cx: 20, cy: 137, r: 400 };
  const lowStar = onCircle(low.cx, low.cy, low.r, -126.7);
  return (
    <svg className="orbit-backdrop" aria-hidden="true" focusable="false">
      <defs>
        <BloomDefs id={id} />
        <linearGradient
          id={id + "-top"}
          gradientUnits="userSpaceOnUse"
          x1="-380"
          y1="0"
          x2="420"
          y2="0"
        >
          <stop offset="0" className="arc-fade" />
          <stop offset="0.22" className="arc-mint-dim" />
          <stop offset="0.36" className="arc-mint" />
          <stop offset="0.55" className="arc-mint-dim" />
          <stop offset="0.8" className="arc-violet" />
          <stop offset="1" className="arc-fade" />
        </linearGradient>
        <linearGradient
          id={id + "-low"}
          gradientUnits="userSpaceOnUse"
          x1="-380"
          y1="0"
          x2="0"
          y2="-300"
        >
          <stop offset="0" className="arc-fade" />
          <stop offset="0.25" className="arc-teal" />
          <stop offset="0.5" className="arc-violet-bright" />
          <stop offset="1" className="arc-violet" />
        </linearGradient>
        <radialGradient id={id + "-haze"}>
          <stop offset="0" className="haze-mint" />
          <stop offset="1" className="bloom-out" />
        </radialGradient>
      </defs>
      <svg x="49%" y="0" overflow="visible">
        <ellipse
          cx={-170}
          cy={95}
          rx={190}
          ry={70}
          fill={`url(#${id}-haze)`}
          transform="rotate(-18 -170 95)"
        />
        <path
          d={arcPath(top.cx, top.cy, top.r, -150, -25)}
          stroke={`url(#${id}-top)`}
          className="orbit-line"
        />
        <path
          d={arcPath(top.cx, top.cy, top.r, -142, -95)}
          stroke={`url(#${id}-top)`}
          className="orbit-line-glow"
        />
        <OrbitStar
          x={topStar.x}
          y={topStar.y}
          tone="violet"
          size={2.6}
          glow={30}
          bloomId={id}
        />
      </svg>
      {lower && (
        <svg x="100%" y="100%" overflow="visible">
          <path
            d={arcPath(low.cx, low.cy, low.r, -160, -88)}
            stroke={`url(#${id}-low)`}
            className="orbit-line"
          />
          <OrbitStar
            x={lowStar.x}
            y={lowStar.y}
            tone="violet"
            size={3}
            glow={70}
            bloomId={id}
          />
        </svg>
      )}
    </svg>
  );
}

/** Lit orbit fragment in the lower part of the sidebar. */
export function SidebarOrbit() {
  const id = useId().replace(/:/g, "");
  const o = { cx: -17, cy: 59, r: 288 };
  return (
    <svg className="sidebar-orbit" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient
          id={id + "-arc"}
          gradientUnits="userSpaceOnUse"
          x1="-10"
          y1="0"
          x2="260"
          y2="0"
        >
          <stop offset="0" className="arc-mint-dim" />
          <stop offset="0.28" className="arc-mint" />
          <stop offset="0.6" className="arc-mint-dim" />
          <stop offset="1" className="arc-fade" />
        </linearGradient>
        <radialGradient id={id + "-haze"}>
          <stop offset="0" className="haze-mint" />
          <stop offset="1" className="bloom-out" />
        </radialGradient>
      </defs>
      <svg x="0" y="100%" overflow="visible">
        <ellipse cx={80} cy={-236} rx={120} ry={60} fill={`url(#${id}-haze)`} />
        <path
          d={arcPath(o.cx, o.cy, o.r, -96, -45)}
          stroke={`url(#${id}-arc)`}
          className="orbit-line"
        />
        <path
          d={arcPath(o.cx, o.cy, o.r, -90, -70)}
          stroke={`url(#${id}-arc)`}
          className="orbit-line-glow"
        />
      </svg>
    </svg>
  );
}

export { arcPath, onCircle };
