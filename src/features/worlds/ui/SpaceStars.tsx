// What every star looks like, drawn for all stars at once: the bright cores
// as one instanced mesh, the glows and rings as instanced camera-facing
// quads (additive, like sprites). A star used to be six objects, so a world of
// a few hundred stars cost over a thousand draw calls per frame; this is
// three. Clicks and drags stay with each <Planet> (an invisible hit sphere),
// which reports where it shows its star through `positions`. View only.
import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { IdeaNode } from "../contracts";
import { planetColors } from "./palette";
import { spriteTexture } from "./SpaceEffects";
import { useDisposable } from "./useDisposable";
import { vector } from "./SpaceLabels";

/** Where each star is shown now (a dragged star moves before it is saved). */
export type StarPositions = RefObject<Map<string, THREE.Vector3>>;

export function starRadius(root: boolean, hub: boolean) {
  return root ? 0.5 : hub ? 0.34 : 0.2;
}
const white = new THREE.Color("#ffffff");
const coreColor = (color: string) => new THREE.Color(color).lerp(white, 0.6);

interface Glow {
  id: string;
  color: THREE.Color;
  scale: number;
  opacity: number;
}
/** The glows and the ring of one star, as its <Planet> used to draw them. */
function starGlows(
  node: IdeaNode,
  root: boolean,
  hub: boolean,
  selected: boolean,
) {
  const r = starRadius(root, hub),
    color = new THREE.Color(planetColors[node.color]),
    core = coreColor(planetColors[node.color]);
  const glows: Glow[] = [
    { id: node.id, color: core, scale: r * 3.4, opacity: 0.95 },
    {
      id: node.id,
      color,
      scale: r * (selected ? 14 : 11),
      opacity: selected ? 0.95 : 0.75,
    },
    {
      id: node.id,
      color,
      scale: r * 30,
      opacity: root ? 0.22 : hub ? 0.16 : 0.07,
    },
  ];
  const rings: Glow[] =
    root || hub || selected
      ? [
          {
            id: node.id,
            color,
            scale: r * (selected ? 6.4 : 5.2),
            opacity: selected ? 0.85 : 0.35,
          },
        ]
      : [];
  return { glows, rings };
}

const billboardVertex = /* glsl */ `
attribute float instanceOpacity;
varying vec2 vUv;
varying vec3 vColor;
varying float vOpacity;
void main() {
  vUv = uv;
  vColor = instanceColor;
  vOpacity = instanceOpacity;
  // A sprite: the quad faces the camera, sized in world units.
  vec4 center = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float scale = length(instanceMatrix[0].xyz);
  center.xy += position.xy * scale;
  gl_Position = projectionMatrix * center;
}`;
const billboardFragment = /* glsl */ `
uniform sampler2D map;
varying vec2 vUv;
varying vec3 vColor;
varying float vOpacity;
void main() {
  vec4 texel = texture2D(map, vUv);
  gl_FragColor = vec4(vColor * texel.rgb, texel.a * vOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Instanced additive quads with one texture (glow or ring). */
function Billboards({
  items,
  kind,
  positions,
  nodes,
}: {
  items: Glow[];
  kind: "glow" | "ring";
  positions: StarPositions;
  nodes: Map<string, IdeaNode>;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geometry = useDisposable(() => new THREE.PlaneGeometry(1, 1), []);
  const material = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: billboardVertex,
        fragmentShader: billboardFragment,
        uniforms: { map: { value: spriteTexture(kind) } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [kind],
  );
  const opacity = useMemo(() => {
    const attribute = new THREE.InstancedBufferAttribute(
      new Float32Array(items.map((g) => g.opacity)),
      1,
    );
    return attribute;
  }, [items]);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    geometry.setAttribute("instanceOpacity", opacity);
    items.forEach((g, i) => m.setColorAt(i, g.color));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [items, geometry, opacity]);
  usePlaceInstances(mesh, items, positions, nodes, (g) => g.scale);
  if (!items.length) return null;
  return (
    <instancedMesh
      key={items.length}
      ref={mesh}
      args={[geometry, material, items.length]}
      frustumCulled={false}
      raycast={() => {}}
    />
  );
}

/** Moves the instances to their stars on every rendered frame. */
function usePlaceInstances<T extends { id: string }>(
  mesh: RefObject<THREE.InstancedMesh | null>,
  items: T[],
  positions: StarPositions,
  nodes: Map<string, IdeaNode>,
  scale: (item: T) => number,
) {
  const matrix = useRef(new THREE.Matrix4()).current,
    place = useRef(new THREE.Vector3()).current,
    size = useRef(new THREE.Vector3()).current,
    turn = useRef(new THREE.Quaternion()).current;
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    items.forEach((item, i) => {
      const shown = positions.current.get(item.id),
        node = nodes.get(item.id);
      if (shown) place.copy(shown);
      else if (node) vector(node.position, place);
      const s = scale(item);
      m.setMatrixAt(i, matrix.compose(place, turn, size.set(s, s, s)));
    });
    m.instanceMatrix.needsUpdate = true;
  });
}

export function StarVisuals({
  nodes,
  rootId,
  hubs,
  selectedId,
  positions,
}: {
  nodes: IdeaNode[];
  rootId: string;
  hubs: Set<string | null>;
  selectedId: string | null;
  positions: StarPositions;
}) {
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const { glows, rings, cores } = useMemo(() => {
    const glows: Glow[] = [],
      rings: Glow[] = [],
      cores: Glow[] = [];
    for (const n of nodes) {
      const root = n.id === rootId,
        hub = hubs.has(n.id),
        star = starGlows(n, root, hub, n.id === selectedId);
      glows.push(...star.glows);
      rings.push(...star.rings);
      cores.push({
        id: n.id,
        color: coreColor(planetColors[n.color]),
        scale: starRadius(root, hub) * 0.62,
        opacity: 1,
      });
    }
    return { glows, rings, cores };
  }, [nodes, rootId, hubs, selectedId]);
  const coreMesh = useRef<THREE.InstancedMesh>(null);
  const sphere = useDisposable(() => new THREE.SphereGeometry(1, 32, 24), []);
  const basic = useDisposable(() => new THREE.MeshBasicMaterial(), []);
  useLayoutEffect(() => {
    const m = coreMesh.current;
    if (!m) return;
    cores.forEach((c, i) => m.setColorAt(i, c.color));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [cores]);
  usePlaceInstances(coreMesh, cores, positions, byId, (c) => c.scale);
  return (
    <>
      {cores.length > 0 && (
        <instancedMesh
          key={cores.length}
          ref={coreMesh}
          args={[sphere, basic, cores.length]}
          frustumCulled={false}
          raycast={() => {}}
        />
      )}
      <Billboards
        items={glows}
        kind="glow"
        positions={positions}
        nodes={byId}
      />
      <Billboards
        items={rings}
        kind="ring"
        positions={positions}
        nodes={byId}
      />
    </>
  );
}
