// Visual layer of the 3D space: cluster nebulae, glow sprites and links.
// Purely presentational; nothing here reads or writes idea data.
import { useMemo } from "react";
import * as THREE from "three";
import { Line } from "@react-three/drei";
import { spaceColors } from "./palette";

const textures = new Map<string, THREE.Texture>();

/** Cached canvas textures: a soft radial glow and a thin ring. */
export function spriteTexture(kind: "glow" | "ring"): THREE.Texture {
  const cached = textures.get(kind);
  if (cached) return cached;
  const size = 256,
    canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  if (kind === "glow") {
    const gradient = g.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    );
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.12, "rgba(255,255,255,0.55)");
    gradient.addColorStop(0.35, "rgba(255,255,255,0.16)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gradient;
    g.fillRect(0, 0, size, size);
  } else {
    g.strokeStyle = "rgba(255,255,255,0.9)";
    g.lineWidth = 3;
    g.beginPath();
    g.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
    g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  textures.set(kind, texture);
  return texture;
}

/** Camera-facing additive sprite; ignored by raycasting. */
export function GlowSprite({
  color,
  scale,
  opacity,
  kind = "glow",
}: {
  color: string;
  scale: number;
  opacity: number;
  kind?: "glow" | "ring";
}) {
  return (
    <sprite scale={[scale, scale, 1]} raycast={() => {}}>
      <spriteMaterial
        map={spriteTexture(kind)}
        color={color}
        transparent
        opacity={opacity}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </sprite>
  );
}

export interface SceneEdge {
  from: THREE.Vector3;
  to: THREE.Vector3;
  color: string;
  /** 1 for the highlighted branch (or when nothing is selected), less to dim. */
  strength: number;
}

const CURVE_SEGMENTS = 14,
  CURVE_BEND = 0.16,
  WORLD_UP = new THREE.Vector3(0, 1, 0),
  WORLD_SIDE = new THREE.Vector3(1, 0, 0);
/** Points of a gently bent link: a quadratic Bezier whose control point is
 *  pushed sideways from the midpoint, deterministic for the same endpoints. */
function curvePoints(from: THREE.Vector3, to: THREE.Vector3) {
  const dir = to.clone().sub(from),
    length = dir.length();
  if (length < 1e-6) return [from, to];
  const axis =
      Math.abs(dir.clone().normalize().dot(WORLD_UP)) > 0.95
        ? WORLD_SIDE
        : WORLD_UP,
    side = dir.clone().cross(axis).normalize(),
    control = from
      .clone()
      .add(to)
      .multiplyScalar(0.5)
      .addScaledVector(side, length * CURVE_BEND);
  return new THREE.QuadraticBezierCurve3(from, control, to).getPoints(
    CURVE_SEGMENTS,
  );
}

/** Links: colored by parent, gently curved, drawn as a thin bright core
 *  over a wide faint halo (screen-space widths, one draw call per pass).
 *  Dimmed edges are darkened, which reads as fainter with additive blending. */
export function GlowLines({
  edges,
  dashed = false,
}: {
  edges: SceneEdge[];
  dashed?: boolean;
}) {
  const { points, colors } = useMemo(() => {
    const points: THREE.Vector3[] = [],
      colors: [number, number, number][] = [],
      c = new THREE.Color();
    for (const e of edges) {
      const curve = curvePoints(e.from, e.to);
      c.set(e.color).multiplyScalar(e.strength);
      for (let i = 0; i < curve.length - 1; i++) {
        points.push(curve[i], curve[i + 1]);
        colors.push([c.r, c.g, c.b], [c.r, c.g, c.b]);
      }
    }
    return { points, colors };
  }, [edges]);
  if (!points.length) return null;
  const common = {
    points,
    vertexColors: colors,
    segments: true,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    raycast: () => {},
  };
  return (
    <>
      {!dashed && <Line {...common} lineWidth={7} opacity={0.12} />}
      <Line
        {...common}
        lineWidth={dashed ? 1.2 : 1.7}
        opacity={dashed ? 0.55 : 0.85}
        dashed={dashed}
        dashSize={0.18}
        gapSize={0.14}
      />
    </>
  );
}

/** Big colored glow around the visible cluster of ideas (the "nebula core"). */
export function ClusterNebula({
  center,
  radius,
}: {
  center: THREE.Vector3;
  radius: number;
}) {
  const r = Math.max(6, radius);
  const [magenta, indigo, teal, rose] = [
    spaceColors.nebulae[0],
    spaceColors.nebulae[1],
    spaceColors.nebulae[2],
    spaceColors.nebulae[3],
  ];
  const clouds: [THREE.Vector3, number, string, number][] = [
    [new THREE.Vector3(0, 0, -r * 0.6), r * 4.2, magenta, 0.5],
    [new THREE.Vector3(-r * 1.1, r * 0.5, -r), r * 3.6, indigo, 0.42],
    [new THREE.Vector3(r * 1.5, -r * 0.3, -r * 0.8), r * 3.2, teal, 0.32],
    [new THREE.Vector3(r * 0.3, -r * 0.9, -r * 0.4), r * 2.2, rose, 0.28],
  ];
  return (
    <group position={center}>
      {clouds.map(([offset, scale, color, opacity], i) => (
        <group key={i} position={offset}>
          <GlowSprite color={color} scale={scale} opacity={opacity} />
        </group>
      ))}
    </group>
  );
}
