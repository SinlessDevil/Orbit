// Decorative constellation around the Welcome card: the app's four sections
// (Tasks, Notes, Worlds, Design) as linked star nodes with preview images. Not
// interactive (aria-hidden). Geometry is relative to the screen center,
// measured on the reference docs/design/orbit/02-welcome.png at 1440px and
// wider; smaller windows scale the whole scene down continuously
// (welcomeOrbitLayout.ts), written straight into CSS variables while the
// window is resized, without re-rendering.
import { useId, useLayoutEffect, useRef } from "react";
import { CheckSquare, FileText, Orbit, PenTool } from "lucide-react";
import { useTranslator } from "../platform/localization/presentation/LanguageProvider";
import { arcPath, BloomDefs, OrbitStar } from "./OrbitBackdrop";
import { welcomeOrbitLayout } from "./welcomeOrbitLayout";
import mountains from "./assets/orbit/mountains.webp";
import leaves from "./assets/orbit/leaves.webp";
import galaxy from "./assets/orbit/galaxy.webp";
import dunes from "./assets/orbit/dunes.webp";

type Tone = "violet" | "mint" | "white";
const NODES: {
  x: number;
  y: number;
  tone: Tone;
  size: number;
  glow: number;
}[] = [
  { x: -518, y: -163, tone: "mint", size: 4, glow: 16 },
  { x: -627, y: -66, tone: "violet", size: 3.4, glow: 16 },
  { x: -524, y: 7, tone: "white", size: 1.6, glow: 26 },
  { x: -569, y: 160, tone: "mint", size: 4, glow: 16 },
  { x: -626, y: 256, tone: "white", size: 2.6, glow: 10 },
  { x: 640, y: -101, tone: "white", size: 3.4, glow: 16 },
  { x: 447, y: 18, tone: "violet", size: 4.4, glow: 26 },
  { x: 588, y: 192, tone: "mint", size: 4, glow: 16 },
  { x: -340, y: -302, tone: "violet", size: 2.4, glow: 14 },
  { x: 323, y: -317, tone: "white", size: 1.4, glow: 8 },
  { x: 362, y: -320, tone: "white", size: 1.2, glow: 60 },
  { x: 319, y: 290, tone: "violet", size: 2, glow: 12 },
  { x: -313, y: 293, tone: "violet", size: 1.4, glow: 8 },
];
const LINES = [
  "M -546 -187 L -518 -163",
  "M -518 -163 Q -600 -130 -627 -66",
  "M -627 -66 Q -555 40 -569 160",
  "M -595 145 L -569 160",
  "M -569 160 L -626 256",
  "M 588 -178 L 640 -101",
  "M 640 -101 L 598 -74",
  "M 447 18 L 588 192",
  "M 606 166 L 588 192",
  "M 588 192 L 572 192",
  "M -518 -163 L -506 -163",
  "M -569 160 L -552 160",
];

export function WelcomeOrbits() {
  const translateText = useTranslator();
  const id = useId().replace(/:/g, "");
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const fit = () => {
      const { scale, detail } = welcomeOrbitLayout(
        element.clientWidth,
        element.clientHeight,
      );
      element.style.setProperty("--orbit-scale", String(scale));
      element.style.setProperty("--orbit-detail", String(detail));
      element.toggleAttribute("data-no-detail", detail === 0);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="welcome-orbits" aria-hidden="true" ref={root}>
      <div className="welcome-orbits-scene">
        <svg className="welcome-sky" focusable="false">
          <defs>
            <BloomDefs id={id} />
            <linearGradient
              id={id + "-ring"}
              gradientUnits="userSpaceOnUse"
              x1="-460"
              y1="-460"
              x2="460"
              y2="460"
            >
              <stop offset="0" className="arc-dim" />
              <stop offset="0.35" className="arc-mint-dim" />
              <stop offset="0.6" className="arc-dim" />
              <stop offset="1" className="arc-violet" />
            </linearGradient>
            <linearGradient
              id={id + "-crest"}
              gradientUnits="userSpaceOnUse"
              x1="-130"
              y1="0"
              x2="130"
              y2="0"
            >
              <stop offset="0" className="arc-fade" />
              <stop offset="0.5" className="arc-mint" />
              <stop offset="1" className="arc-fade" />
            </linearGradient>
            <radialGradient id={id + "-mint"}>
              <stop offset="0" className="haze-mint" />
              <stop offset="1" className="bloom-out" />
            </radialGradient>
            <radialGradient id={id + "-violet"}>
              <stop offset="0" className="haze-violet" />
              <stop offset="1" className="bloom-out" />
            </radialGradient>
            <radialGradient id={id + "-blue"}>
              <stop offset="0" className="haze-blue" />
              <stop offset="1" className="bloom-out" />
            </radialGradient>
          </defs>
          <svg x="50%" y="50%" overflow="visible">
            <ellipse
              cx={0}
              cy={-300}
              rx={190}
              ry={70}
              fill={`url(#${id}-mint)`}
            />
            <ellipse
              cx={-520}
              cy={10}
              rx={110}
              ry={110}
              fill={`url(#${id}-blue)`}
            />
            <ellipse
              cx={360}
              cy={-318}
              rx={70}
              ry={70}
              fill={`url(#${id}-blue)`}
            />
            <ellipse
              cx={470}
              cy={60}
              rx={200}
              ry={170}
              fill={`url(#${id}-violet)`}
            />
            <circle r={371} cy={-9} className="welcome-ring" />
            <circle
              r={451}
              cy={-9}
              className="welcome-ring strong"
              stroke={`url(#${id}-ring)`}
            />
            <circle r={655} cy={-9} className="welcome-ring faint" />
            <path
              d={arcPath(0, 200, 494, -102, -78)}
              stroke={`url(#${id}-crest)`}
              className="orbit-line"
            />
            <path
              d={arcPath(0, 200, 494, -99, -81)}
              stroke={`url(#${id}-crest)`}
              className="orbit-line-glow"
            />
            <g className="welcome-detail">
              <g className="welcome-links">
                {LINES.map((d) => (
                  <path key={d} d={d} className="constellation-line" />
                ))}
                {NODES.map((n) => (
                  <OrbitStar
                    key={`${n.x},${n.y}`}
                    x={n.x}
                    y={n.y}
                    tone={n.tone}
                    size={n.size}
                    glow={n.glow}
                    bloomId={id}
                  />
                ))}
              </g>
            </g>
          </svg>
        </svg>
        <div className="welcome-detail">
          <span className="orbit-tile tile-tasks">
            <img src={mountains} alt="" draggable={false} />
          </span>
          <span className="orbit-tile tile-space">
            <img src={leaves} alt="" draggable={false} />
          </span>
          <span className="orbit-tile tile-notes">
            <img src={galaxy} alt="" draggable={false} />
          </span>
          <span className="orbit-tile tile-design">
            <img src={dunes} alt="" draggable={false} />
          </span>
          <span className="orbit-chip chip-tasks">
            <CheckSquare size={16} />
            {translateText("Задачи")}
          </span>
          <span className="orbit-chip chip-space">
            <Orbit size={16} />
            {translateText("Миры")}
          </span>
          <span className="orbit-chip chip-notes violet">
            <FileText size={16} />
            {translateText("Заметки")}
          </span>
          <span className="orbit-chip chip-design violet">
            <PenTool size={16} />
            {translateText("Дизайн")}
          </span>
        </div>
      </div>
    </div>
  );
}
