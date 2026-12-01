// Visual layer of the 3D space: cluster nebulae, glow sprites and links.
// Purely presentational; nothing here reads or writes idea data.
import { useMemo } from "react";
import * as THREE from "three";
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
}

/** Hierarchy links: colored by parent, additive, softly transparent. */
export function GlowLines({
  edges,
  dashed = false,
}: {
  edges: SceneEdge[];
  dashed?: boolean;
}) {
  const geometry = useMemo(() => {
    const positions: number[] = [],
      colors: number[] = [],
      c = new THREE.Color();
    for (const e of edges) {
      positions.push(...e.from.toArray(), ...e.to.toArray());
      c.set(e.color);
      colors.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return g;
  }, [edges]);
  return (
    <lineSegments
      geometry={geometry}
      raycast={() => {}}
      onUpdate={(l) => dashed && l.computeLineDistances()}
    >
      {dashed ? (
        <lineDashedMaterial
          vertexColors
          transparent
          opacity={0.55}
          dashSize={0.18}
          gapSize={0.14}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      ) : (
        <lineBasicMaterial
          vertexColors
          transparent
          opacity={0.42}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      )}
    </lineSegments>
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
