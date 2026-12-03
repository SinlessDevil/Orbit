// Visual layer of the 3D space: glow sprites, links and branch particles.
// Purely presentational; nothing here reads or writes idea data.
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Line } from "@react-three/drei";
import { useDisposable } from "./useDisposable";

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

/** Lights travelling along the links of the selected branch, in the manner
 *  of 3d-force-graph's directional particles: two per link, parent to child.
 *  Positions are sampled from the same curves the links use. */
export function BranchParticles({ edges }: { edges: SceneEdge[] }) {
  const points = useRef<THREE.Points>(null);
  const curves = useMemo(
    () => edges.map((e) => curvePoints(e.from, e.to)),
    [edges],
  );
  // Rebuilt when the selected branch changes; the previous one is disposed.
  const geometry = useDisposable(() => {
    const g = new THREE.BufferGeometry(),
      colors: number[] = [],
      c = new THREE.Color();
    for (const e of edges) {
      c.set(e.color);
      colors.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(new Float32Array(edges.length * 6), 3),
    );
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return g;
  }, [edges]);
  const point = useRef(new THREE.Vector3()).current;
  useFrame(({ clock }) => {
    const positions = geometry.getAttribute("position");
    curves.forEach((curve, i) => {
      for (let k = 0; k < 2; k++) {
        const t = (clock.elapsedTime * 0.22 + k * 0.5 + i * 0.137) % 1,
          f = t * (curve.length - 1),
          j = Math.floor(f);
        point.lerpVectors(
          curve[j],
          curve[Math.min(j + 1, curve.length - 1)],
          f - j,
        );
        positions.setXYZ(i * 2 + k, point.x, point.y, point.z);
      }
    });
    positions.needsUpdate = true;
  });
  if (!edges.length) return null;
  return (
    <points ref={points} geometry={geometry} raycast={() => {}}>
      <pointsMaterial
        map={spriteTexture("glow")}
        vertexColors
        size={0.34}
        transparent
        opacity={0.95}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}
