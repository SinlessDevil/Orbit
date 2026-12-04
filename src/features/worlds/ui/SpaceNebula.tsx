// Natural nebula sky, painted once. A fragment shader computes layered,
// domain-warped 3D noise for every direction of an equirectangular texture
// (no seams): violet/magenta/teal/blue clouds, dark dust lanes and a faint
// galactic band. The result is baked into a render target on mount and
// shown on the inside of the sky sphere, so later frames cost one texture
// lookup; the shader compiles in the background first. Approach after procedural space skyboxes (noise nebulae and a
// galactic band, baked because the shader is heavy).
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { spaceColors } from "./palette";

const WIDTH = 2048,
  HEIGHT = 1024;

const fragment = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uBase, uViolet, uMagenta, uTeal, uBlue, uBand;

// Hash-based 3D value noise and fBm (no textures, deterministic).
float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
        mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
        mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 6; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return v;
}
// Cloud density: warped fBm pushed into soft wisps.
float cloud(vec3 d, float scale, vec3 offset, float cut) {
  vec3 p = d * scale + offset;
  vec3 warp = vec3(fbm(p + 1.7), fbm(p + 9.2), fbm(p + 4.4));
  float n = fbm(p + 1.6 * warp);
  return smoothstep(cut, cut + 0.32, n);
}

void main() {
  float lon = (vUv.x - 0.5) * 6.2831853;
  float lat = (vUv.y - 0.5) * 3.1415926;
  vec3 d = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));

  // Galactic band: a tilted great circle with a soft falloff.
  vec3 bandNormal = normalize(vec3(0.32, 0.86, 0.4));
  float band = exp(-pow(dot(d, bandNormal) / 0.28, 2.0));

  float violet = cloud(d, 1.6, vec3(3.1), 0.56) * (0.45 + 0.7 * band);
  float magenta = cloud(d, 2.3, vec3(7.4, 1.2, 5.0), 0.62);
  float teal = cloud(d, 1.9, vec3(-4.0, 6.3, 2.2), 0.63);
  float blue = cloud(d, 1.2, vec3(12.0, -3.0, 8.0), 0.55);
  // Bright filaments: thin ridges where the warped noise crosses 0.5.
  float ridge = 1.0 - abs(fbm(d * 2.6 + vec3(5.0)) * 2.0 - 1.0);
  ridge = pow(ridge, 6.0);
  // Dust lanes: darker veins that cut through the brighter clouds.
  float dust = smoothstep(0.5, 0.74, fbm(d * 3.4 + vec3(2.0, 5.0, 1.0)));

  vec3 color = uBase;
  color += uBlue * blue * 0.2;
  color += uViolet * violet * 0.3;
  color += uMagenta * magenta * 0.2;
  color += uTeal * teal * 0.18;
  color += uViolet * ridge * (violet + magenta) * 0.35;
  color += uBand * band * fbm(d * 6.0) * 0.06;
  color *= 1.0 - 0.7 * dust;
  // Tiny unresolved stars inside the band make it read as a galaxy.
  float speck = step(0.986, noise(d * 420.0)) * (0.2 + band);
  color += vec3(speck) * 0.3;
  gl_FragColor = vec4(color, 1.0);
}
`;

const vertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Renders the nebula once into a texture owned by this component. */
function useBakedNebula() {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const target = useMemo(
    () =>
      new THREE.WebGLRenderTarget(WIDTH, HEIGHT, {
        colorSpace: THREE.SRGBColorSpace,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      }),
    [],
  );
  useEffect(() => {
    const c = (hex: string) => new THREE.Color(hex);
    const sky = spaceColors.sky;
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: {
        uBase: { value: c(sky.base) },
        uViolet: { value: c(sky.violet) },
        uMagenta: { value: c(sky.magenta) },
        uTeal: { value: c(sky.teal) },
        uBlue: { value: c(sky.blue) },
        uBand: { value: c(sky.band) },
      },
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    const scene = new THREE.Scene();
    scene.add(quad);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    let alive = true;
    const release = () => {
      quad.geometry.dispose();
      material.dispose();
    };
    // The shader takes seconds to compile on Direct3D (its noise loops are
    // unrolled): compile it in the background (KHR_parallel_shader_compile)
    // so the window keeps responding, then paint once and repaint the frame.
    gl.compileAsync(scene, camera)
      .then(() => {
        if (!alive) return;
        const previous = gl.getRenderTarget();
        gl.setRenderTarget(target);
        gl.render(scene, camera);
        gl.setRenderTarget(previous);
        // Marks the canvas once the sky is painted (scenarios wait for it).
        gl.domElement.dataset.sky = "ready";
        invalidate();
      })
      .catch((e: unknown) => console.error("Nebula", e))
      .finally(release);
    return () => {
      alive = false;
      target.dispose();
    };
  }, [gl, target, invalidate]);
  return target.texture;
}

/** Inside of the sky sphere, painted with the baked nebula. */
export function SpaceNebula({ radius }: { radius: number }) {
  const texture = useBakedNebula();
  return (
    <mesh renderOrder={-1001} raycast={() => {}}>
      <sphereGeometry args={[radius, 64, 32]} />
      <meshBasicMaterial
        map={texture}
        side={THREE.BackSide}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
