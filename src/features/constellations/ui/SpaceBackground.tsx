// The distant sky follows camera translation, but keeps its world orientation.
// Stars lie on a sphere: zooming or panning cannot reveal a finite box.
import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { spaceColors } from "./palette";
import { spriteTexture } from "./SpaceEffects";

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

export const SpaceBackground = memo(function SpaceBackground() {
  const sky = useRef<THREE.Group>(null);
  const { layers, clouds } = useMemo(() => {
    const random = seeded(71);
    const layers = spaceColors.stars.map((color, layer) => ({
      color,
      size: [1.1, 1.7, 2.4][layer],
      opacity: [0.75, 0.55, 0.4][layer],
      positions: new Float32Array(
        Array.from({ length: [2400, 700, 160][layer] }, () =>
          skyPoint(random).toArray(),
        ).flat(),
      ),
    }));
    const cloudRandom = seeded(19);
    const clouds = Array.from({ length: 9 }, (_, i) => ({
      position: skyPoint(cloudRandom),
      scale: SKY_RADIUS * (0.7 + cloudRandom() * 0.8),
      color: spaceColors.nebulae[i % spaceColors.nebulae.length],
      opacity: 0.3 + cloudRandom() * 0.25,
    }));
    return { layers, clouds };
  }, []);

  // Mount after CameraRig so short fly-to animations update the camera first.
  // This callback only runs on demanded frames; it never invalidates the scene.
  useFrame(({ camera }) => sky.current?.position.copy(camera.position));

  return (
    <group ref={sky}>
      {clouds.map((c, i) => (
        <sprite
          key={i}
          position={c.position}
          scale={[c.scale, c.scale, 1]}
          renderOrder={-1000}
          raycast={() => {}}
        >
          <spriteMaterial
            map={spriteTexture("glow")}
            color={c.color}
            transparent
            opacity={c.opacity}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </sprite>
      ))}
      {layers.map((l) => (
        <points key={l.color} renderOrder={-999} raycast={() => {}}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[l.positions, 3]}
            />
          </bufferGeometry>
          <pointsMaterial
            size={l.size}
            color={l.color}
            transparent
            opacity={l.opacity}
            sizeAttenuation={false}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      ))}
    </group>
  );
});
