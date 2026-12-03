// The distant sky follows camera translation, but keeps its world orientation.
// Stars lie on a sphere: zooming or panning cannot reveal a finite box.
// Layers, back to front: the baked nebula (SpaceNebula), twinkling stars of
// three sizes and a rare shooting star (SpaceAmbient). Twinkle and meteors
// only move while the ambient clock runs; otherwise the sky is still.
import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { spaceColors } from "./palette";
import { SpaceNebula } from "./SpaceNebula";
import { Meteors } from "./SpaceAmbient";

const SKY_RADIUS = 2400; // Inside the camera's far plane (5000).

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function skyPoint(random: () => number) {
  return new THREE.Vector3().setFromSphericalCoords(
    SKY_RADIUS,
    Math.acos(2 * random() - 1),
    random() * Math.PI * 2,
  );
}

const starVertex = /* glsl */ `
attribute float aPhase;
uniform float uTime, uSize;
varying float vTwinkle;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  float size = uSize * (0.7 + 0.6 * fract(aPhase * 7.13));
  gl_PointSize = size;
  // Each star breathes at its own speed; most barely change.
  vTwinkle = 0.72 + 0.28 * sin(uTime * (0.6 + fract(aPhase) * 1.8) + aPhase * 6.28);
}`;
const starFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vTwinkle;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float core = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(uColor, core * core * uOpacity * vTwinkle);
}`;

function StarLayer({
  positions,
  phases,
  color,
  size,
  opacity,
}: {
  positions: Float32Array;
  phases: Float32Array;
  color: string;
  size: number;
  opacity: number;
}) {
  const material = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSize: { value: size },
      uOpacity: { value: opacity },
      uColor: { value: new THREE.Color(color) },
    }),
    [color, size, opacity],
  );
  useFrame(({ clock }) => {
    if (material.current)
      material.current.uniforms.uTime.value = clock.elapsedTime;
  });
  return (
    <points renderOrder={-999} raycast={() => {}}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-aPhase" args={[phases, 1]} />
      </bufferGeometry>
      <shaderMaterial
        ref={material}
        vertexShader={starVertex}
        fragmentShader={starFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

export const SpaceBackground = memo(function SpaceBackground() {
  const sky = useRef<THREE.Group>(null);
  const layers = useMemo(() => {
    const random = seeded(71);
    return spaceColors.stars.map((color, layer) => {
      const count = [2600, 760, 170][layer];
      return {
        color,
        size: [2.2, 3.4, 5.2][layer],
        opacity: [0.8, 0.65, 0.55][layer],
        positions: new Float32Array(
          Array.from({ length: count }, () =>
            skyPoint(random).toArray(),
          ).flat(),
        ),
        phases: Float32Array.from({ length: count }, () => random() * 100),
      };
    });
  }, []);

  // Mount after CameraRig so short fly-to animations update the camera first.
  // This callback only runs on rendered frames; it never invalidates the scene.
  useFrame(({ camera }) => sky.current?.position.copy(camera.position));

  return (
    <group ref={sky}>
      <SpaceNebula radius={SKY_RADIUS * 1.05} />
      {layers.map((l) => (
        <StarLayer key={l.color} {...l} />
      ))}
      <Meteors radius={SKY_RADIUS} />
    </group>
  );
});
