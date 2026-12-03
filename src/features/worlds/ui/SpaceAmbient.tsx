// Living space: a light ambient simulation around the ideas — drifting dust,
// a few asteroids on slow far orbits and rare shooting stars. Everything is
// decoration: it ignores the pointer and never touches idea data.
//
// Cost control: the scene still renders on demand. While "live" is on, the
// window is visible and focused and the system does not ask for reduced
// motion, AmbientClock requests at most 30 frames per second; otherwise
// nothing animates and idle frames cost nothing. Dust moves in the vertex
// shader, so the CPU only updates a dozen asteroid matrices per frame.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useReducedMotion } from "../../../app/presentation/useReducedMotion";
import { spaceColors } from "./palette";
import { useDisposable } from "./useDisposable";

const FRAME_MS = 1000 / 30;

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/** True while ambient motion may run: on, visible, focused, motion allowed. */
export function useAmbientActive(enabled: boolean) {
  const reduced = useReducedMotion();
  const [present, setPresent] = useState(
    () => document.visibilityState === "visible" && document.hasFocus(),
  );
  useEffect(() => {
    const update = () =>
      setPresent(document.visibilityState === "visible" && document.hasFocus());
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
    };
  }, []);
  return enabled && present && !reduced;
}

/** Requests frames at a capped rate while active; nothing otherwise. */
export function AmbientClock({ active }: { active: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!active) return;
    let frame = 0,
      last = 0;
    const loop = (now: number) => {
      if (now - last >= FRAME_MS) {
        last = now;
        invalidate();
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [active, invalidate]);
  return null;
}

const dustVertex = /* glsl */ `
attribute float aPhase;
uniform float uTime, uSize;
varying float vFade;
void main() {
  vec3 p = position + vec3(
    sin(uTime * 0.05 + aPhase) * 1.6,
    cos(uTime * 0.04 + aPhase * 1.3) * 1.1,
    sin(uTime * 0.03 + aPhase * 0.7) * 1.4);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.6 + 0.4 * fract(aPhase)) * (60.0 / -mv.z);
  vFade = 0.55 + 0.45 * sin(uTime * 0.3 + aPhase * 5.0);
}`;
const dustFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vFade;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(uColor, a * uOpacity * vFade);
}`;

/** Faint dust drifting through the space around the cluster. */
export function SpaceDust({
  center,
  radius,
}: {
  center: THREE.Vector3;
  radius: number;
}) {
  const material = useRef<THREE.ShaderMaterial>(null);
  // A new cluster size rebuilds the dust; the old buffers are disposed.
  const geometry = useDisposable(() => {
    const random = seeded(311),
      count = 900,
      positions = new Float32Array(count * 3),
      phases = new Float32Array(count),
      r = Math.max(30, radius * 3.2);
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3()
        .randomDirection()
        .multiplyScalar(r * Math.cbrt(random()));
      v.set(v.x * (random() + 0.5), v.y * 0.7, v.z);
      positions.set(v.toArray(), i * 3);
      phases[i] = random() * 100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    return g;
  }, [radius]);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSize: { value: 2.2 },
      uOpacity: { value: 0.28 },
      uColor: { value: new THREE.Color(spaceColors.dust) },
    }),
    [],
  );
  useFrame(({ clock }) => {
    if (material.current)
      material.current.uniforms.uTime.value = clock.elapsedTime;
  });
  return (
    <points
      position={center}
      geometry={geometry}
      raycast={() => {}}
      renderOrder={-10}
    >
      <shaderMaterial
        ref={material}
        vertexShader={dustVertex}
        fragmentShader={dustFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/** A dozen rough rocks on slow, tilted orbits far outside the cluster. */
export function Asteroids({
  center,
  radius,
}: {
  center: THREE.Vector3;
  radius: number;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const rocks = useMemo(() => {
    const random = seeded(97),
      base = Math.max(14, radius * 2.1);
    return Array.from({ length: 12 }, () => ({
      orbit: base * (0.9 + random() * 0.7),
      angle: random() * Math.PI * 2,
      speed: (0.006 + random() * 0.01) * (random() < 0.5 ? -1 : 1),
      tilt: (random() - 0.5) * 0.9,
      lift: (random() - 0.5) * base * 0.25,
      spin: new THREE.Vector3(random(), random(), random()).multiplyScalar(0.3),
      scale: new THREE.Vector3(
        0.18 + random() * 0.35,
        0.14 + random() * 0.25,
        0.16 + random() * 0.3,
      ),
    }));
  }, [radius]);
  const geometry = useDisposable(
    () => new THREE.DodecahedronGeometry(1, 0),
    [],
  );
  const matrix = useRef(new THREE.Matrix4()).current,
    rotation = useRef(new THREE.Euler()).current,
    quaternion = useRef(new THREE.Quaternion()).current,
    position = useRef(new THREE.Vector3()).current;
  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m) return;
    const t = clock.elapsedTime;
    rocks.forEach((r, i) => {
      const a = r.angle + t * r.speed;
      position.set(
        Math.cos(a) * r.orbit,
        r.lift + Math.sin(a) * r.orbit * r.tilt,
        Math.sin(a) * r.orbit,
      );
      rotation.set(t * r.spin.x, t * r.spin.y, t * r.spin.z);
      quaternion.setFromEuler(rotation);
      matrix.compose(position, quaternion, r.scale);
      m.setMatrixAt(i, matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, undefined, rocks.length]}
      position={center}
      raycast={() => {}}
    >
      <meshStandardMaterial
        color={spaceColors.asteroid}
        roughness={1}
        metalness={0}
        flatShading
      />
    </instancedMesh>
  );
}

/** A rare shooting star on the sky sphere (lives inside the sky group). */
export function Meteors({ radius }: { radius: number }) {
  const random = useMemo(() => seeded(5), []);
  const state = useRef({
    next: 6,
    start: 0,
    from: new THREE.Vector3(),
  }).current;
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(new Float32Array(6), 3),
    );
    // Bright head, dark tail: with additive blending the tail fades out.
    g.setAttribute(
      "color",
      new THREE.Float32BufferAttribute([1, 1, 1, 0, 0, 0], 3),
    );
    const l = new THREE.Line(
      g,
      new THREE.LineBasicMaterial({
        color: spaceColors.meteor,
        vertexColors: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    l.visible = false;
    l.renderOrder = -998;
    l.raycast = () => {};
    return l;
  }, []);
  useEffect(
    () => () => {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    },
    [line],
  );
  const direction = useRef(new THREE.Vector3()).current,
    head = useRef(new THREE.Vector3()).current,
    tail = useRef(new THREE.Vector3()).current;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (t >= state.next) {
      // New meteor: somewhere in the upper sky, gliding sideways and down.
      state.start = t;
      state.next = t + 9 + random() * 16;
      state.from
        .set(random() * 2 - 1, 0.25 + random() * 0.6, random() * 2 - 1)
        .normalize()
        .multiplyScalar(radius * 0.9);
      direction
        .set(random() - 0.5, -0.45, random() - 0.5)
        .normalize()
        .multiplyScalar(radius * 0.35);
    }
    const p = (t - state.start) / 0.9;
    line.visible = p >= 0 && p <= 1;
    if (!line.visible) return;
    head.copy(state.from).addScaledVector(direction, p);
    tail.copy(head).addScaledVector(direction, -0.12);
    const positions = line.geometry.getAttribute("position");
    positions.setXYZ(0, head.x, head.y, head.z);
    positions.setXYZ(1, tail.x, tail.y, tail.z);
    positions.needsUpdate = true;
    (line.material as THREE.LineBasicMaterial).opacity = Math.sin(p * Math.PI);
  });
  return <primitive object={line} />;
}
