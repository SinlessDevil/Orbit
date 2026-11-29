import {
  Component,
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from "react";
import {
  Canvas,
  useFrame,
  useThree,
  type ThreeEvent,
} from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { Focus, Plus, Minus } from "lucide-react";
import type {
  CameraView,
  IdeaAttachment,
  IdeaLink,
  IdeaNode,
  Position3,
} from "../contracts";
import { documentText } from "../domain/rules";
import { mediaUrl } from "../../../platform/files/presentation/media";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { planetColors } from "./palette";
const vector = (p: Position3) =>
  new THREE.Vector3(p.x / 50, -p.y / 50, p.z / 50);
interface Props {
  nodes: IdeaNode[];
  links: IdeaLink[];
  attachments: IdeaAttachment[];
  rootId: string;
  selectedId: string | null;
  camera: CameraView | null;
  focus: { id: string; revision: number } | null;
  onSelect: (id: string) => void;
  onEnter: (id: string) => void;
  onMove: (id: string, p: Position3) => Promise<unknown>;
  onCamera: (camera: CameraView) => void;
  onFallback: () => void;
}
type CameraAction = { type: "fit" | "in" | "out"; revision: number };
export function SpaceCanvas3D(props: Props) {
  const t = useTranslator(),
    [action, setAction] = useState<CameraAction>({ type: "fit", revision: 0 }),
    labels = useRef(new Map<string, HTMLDivElement>());
  return (
    <div className="const-space-canvas" data-testid="space-3d">
      <SpaceError
        onFallback={props.onFallback}
        label={t("3D недоступно. Открыть карту")}
      >
        <Canvas
          frameloop="demand"
          dpr={[1, 1.5]}
          camera={{ position: [0, 4, 13], fov: 43, near: 0.05, far: 5000 }}
          gl={{ antialias: true, alpha: false }}
        >
          <color attach="background" args={["#090d1a"]} />
          <ambientLight intensity={1.3} />
          <directionalLight position={[3, 8, 10]} intensity={1.8} />
          <Scene {...props} action={action} />
          <ProjectedLabels nodes={props.nodes} labels={labels} />
        </Canvas>
      </SpaceError>
      <div className="const-label-layer">
        {props.nodes.map((n) => {
          const cover = props.attachments.find((a) => a.id === n.coverId);
          return (
            <div
              key={n.id}
              ref={(el) => {
                if (el) labels.current.set(n.id, el);
                else labels.current.delete(n.id);
              }}
              className="const-projected-label"
            >
              <button
                type="button"
                className={
                  "const-planet-label " +
                  (n.id === props.selectedId ? "selected" : "")
                }
                aria-label={t("Открыть узел ") + n.title}
                onClick={() => props.onSelect(n.id)}
                onDoubleClick={() => props.onEnter(n.id)}
              >
                <strong>{n.title}</strong>
                {n.id === props.selectedId && documentText(n.document) && (
                  <span>{documentText(n.document).slice(0, 105)}</span>
                )}
                {cover?.hasPreview && (
                  <img src={mediaUrl(cover.hash)} alt="" draggable={false} />
                )}
              </button>
            </div>
          );
        })}
      </div>
      <div className="const-camera-controls">
        <button
          type="button"
          aria-label={t("Приблизить")}
          title={t("Приблизить")}
          onClick={() =>
            setAction((a) => ({ type: "in", revision: a.revision + 1 }))
          }
        >
          <Plus size={16} />
        </button>
        <button
          type="button"
          aria-label={t("Отдалить")}
          title={t("Отдалить")}
          onClick={() =>
            setAction((a) => ({ type: "out", revision: a.revision + 1 }))
          }
        >
          <Minus size={16} />
        </button>
        <button
          type="button"
          onClick={() =>
            setAction((a) => ({ type: "fit", revision: a.revision + 1 }))
          }
        >
          <Focus size={15} />
          {t("Общий вид")}
        </button>
      </div>
      <div className="const-navigation-hint">
        {t("Фон — вращение · правая кнопка — сдвиг · колесо — приближение")}
      </div>
    </div>
  );
}
class SpaceError extends Component<
  { onFallback: () => void; label: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="const-3d-error">
        <button type="button" onClick={this.props.onFallback}>
          {this.props.label}
        </button>
      </div>
    ) : (
      this.props.children
    );
  }
}
function Scene(props: Props & { action: CameraAction }) {
  const [dragging, setDragging] = useState(false),
    controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const geometricEdges = useMemo(
    () =>
      props.nodes
        .filter(
          (n) => n.parentId && props.nodes.some((p) => p.id === n.parentId),
        )
        .map((n) => ({
          id: "parent-" + n.id,
          sourceId: n.parentId!,
          targetId: n.id,
        }))
        .concat(props.links),
    [props.nodes, props.links],
  );
  return (
    <>
      <Starfield />
      <ConnectionLines nodes={props.nodes} edges={geometricEdges} />
      <Orbits nodes={props.nodes} />
      {props.nodes.map((n) => (
        <Planet
          key={n.id}
          node={n}
          selected={n.id === props.selectedId}
          root={n.id === props.rootId}
          onSelect={props.onSelect}
          onEnter={props.onEnter}
          onMove={props.onMove}
          onDragging={setDragging}
        />
      ))}
      <OrbitControls
        ref={controls}
        makeDefault
        enabled={!dragging}
        enableDamping={false}
        minDistance={1.5}
        maxDistance={1500}
        onEnd={() => {
          const c = controls.current;
          if (c)
            props.onCamera({
              position: c.object.position.toArray() as [number, number, number],
              target: c.target.toArray() as [number, number, number],
            });
        }}
      />
      <CameraRig
        controls={controls}
        nodes={props.nodes}
        saved={props.camera}
        focus={props.focus}
        action={props.action}
        onCamera={props.onCamera}
      />
    </>
  );
}
function CameraRig({
  controls,
  nodes,
  saved,
  focus,
  action,
  onCamera,
}: {
  controls: React.RefObject<ComponentRef<typeof OrbitControls> | null>;
  nodes: IdeaNode[];
  saved: CameraView | null;
  focus: Props["focus"];
  action: CameraAction;
  onCamera: Props["onCamera"];
}) {
  const { camera, invalidate } = useThree(),
    animation = useRef<{
      from: THREE.Vector3;
      to: THREE.Vector3;
      targetFrom: THREE.Vector3;
      targetTo: THREE.Vector3;
      at: number;
    } | null>(null),
    initialized = useRef(false),
    latest = useRef({ onCamera, nodes });
  latest.current = { onCamera, nodes };
  function fit() {
    const points = latest.current.nodes.map((n) => vector(n.position));
    const box = new THREE.Box3().setFromPoints(points),
      center = box.isEmpty()
        ? new THREE.Vector3()
        : box.getCenter(new THREE.Vector3()),
      radius = box.isEmpty()
        ? 1
        : Math.max(1, box.getSize(new THREE.Vector3()).length() / 2);
    const perspective = camera as THREE.PerspectiveCamera,
      vertical = THREE.MathUtils.degToRad(perspective.fov),
      horizontal = 2 * Math.atan(Math.tan(vertical / 2) * perspective.aspect),
      distance = Math.max(
        12,
        (radius / Math.sin(Math.min(vertical, horizontal) / 2)) * 1.3,
      );
    return {
      target: center,
      position: center
        .clone()
        .add(
          new THREE.Vector3(0, 0.25, 1).normalize().multiplyScalar(distance),
        ),
    };
  }
  function fly(position: THREE.Vector3, target: THREE.Vector3) {
    const c = controls.current;
    if (!c) return;
    animation.current = {
      from: camera.position.clone(),
      to: position,
      targetFrom: c.target.clone(),
      targetTo: target,
      at: performance.now(),
    };
    invalidate();
  }
  useEffect(() => {
    const c = controls.current;
    if (!c || initialized.current) return;
    initialized.current = true;
    const view = saved
      ? {
          position: new THREE.Vector3(...saved.position),
          target: new THREE.Vector3(...saved.target),
        }
      : fit();
    camera.position.copy(view.position);
    c.target.copy(view.target);
    c.update();
    invalidate();
  }, []);
  useEffect(() => {
    if (!focus) return;
    const n = latest.current.nodes.find((n) => n.id === focus.id);
    if (!n) return;
    const target = vector(n.position),
      c = controls.current;
    if (!c) return;
    const direction = camera.position.clone().sub(c.target).normalize();
    fly(
      target.clone().add(direction.multiplyScalar(n.parentId ? 6 : 8)),
      target,
    );
  }, [focus?.revision, focus?.id]);
  useEffect(() => {
    if (!initialized.current || action.revision === 0) return;
    const c = controls.current;
    if (!c) return;
    if (action.type === "fit") {
      const v = fit();
      fly(v.position, v.target);
    } else {
      const delta = camera.position
        .clone()
        .sub(c.target)
        .multiplyScalar(action.type === "in" ? 0.72 : 1.4);
      fly(c.target.clone().add(delta), c.target.clone());
    }
  }, [action.revision]);
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const start = () => {
      animation.current = null;
    };
    c.addEventListener("start", start);
    return () => {
      c.removeEventListener("start", start);
    };
  }, []);
  useFrame(() => {
    const a = animation.current,
      c = controls.current;
    if (!a || !c) return;
    const progress = Math.min(1, (performance.now() - a.at) / 650),
      ease = 1 - (1 - progress) ** 3;
    camera.position.lerpVectors(a.from, a.to, ease);
    c.target.lerpVectors(a.targetFrom, a.targetTo, ease);
    c.update();
    if (progress < 1) invalidate();
    else {
      animation.current = null;
      latest.current.onCamera({
        position: camera.position.toArray() as [number, number, number],
        target: c.target.toArray() as [number, number, number],
      });
    }
  });
  return null;
}
function Planet({
  node,
  selected,
  root,
  onSelect,
  onEnter,
  onMove,
  onDragging,
}: {
  node: IdeaNode;
  selected: boolean;
  root: boolean;
  onSelect: Props["onSelect"];
  onEnter: Props["onEnter"];
  onMove: Props["onMove"];
  onDragging: (value: boolean) => void;
}) {
  const { camera, invalidate } = useThree(),
    [position, setPosition] = useState(() => vector(node.position)),
    drag = useRef<{
      plane: THREE.Plane;
      offset: THREE.Vector3;
      startX: number;
      startY: number;
    } | null>(null),
    radius = root ? 0.72 : 0.42,
    color = planetColors[node.color];
  useEffect(() => {
    if (!drag.current) setPosition(vector(node.position));
  }, [node.position.x, node.position.y, node.position.z]);
  function down(e: ThreeEvent<PointerEvent>) {
    if (e.button !== 0) return;
    e.stopPropagation();
    drag.current = {
      plane: new THREE.Plane().setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new THREE.Vector3()),
        position,
      ),
      offset: e.point.clone().sub(position),
      startX: e.clientX,
      startY: e.clientY,
    };
    (
      e.target as unknown as { setPointerCapture: (id: number) => void }
    ).setPointerCapture(e.pointerId);
    onDragging(true);
  }
  function move(e: ThreeEvent<PointerEvent>) {
    if (!drag.current) return;
    e.stopPropagation();
    if (
      Math.hypot(
        e.clientX - drag.current.startX,
        e.clientY - drag.current.startY,
      ) < 4
    )
      return;
    const p = e.ray.intersectPlane(drag.current.plane, new THREE.Vector3());
    if (p) {
      setPosition(p.sub(drag.current.offset));
      invalidate();
    }
  }
  function up(e: ThreeEvent<PointerEvent>) {
    const start = drag.current;
    if (!start) return;
    e.stopPropagation();
    drag.current = null;
    onDragging(false);
    (
      e.target as unknown as { releasePointerCapture: (id: number) => void }
    ).releasePointerCapture(e.pointerId);
    if (Math.hypot(e.clientX - start.startX, e.clientY - start.startY) >= 4)
      void onMove(node.id, {
        x: position.x * 50,
        y: -position.y * 50,
        z: position.z * 50,
      });
  }
  return (
    <group position={position}>
      <mesh
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          drag.current = null;
          onDragging(false);
          setPosition(vector(node.position));
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta < 4) onSelect(node.id);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onEnter(node.id);
        }}
      >
        <sphereGeometry args={[radius, 32, 24]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={root ? 0.9 : 0.55}
          roughness={0.36}
          metalness={0.15}
        />
      </mesh>
      <mesh raycast={() => {}}>
        <sphereGeometry args={[radius * 1.42, 24, 16]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={selected ? 0.14 : 0.065}
          depthWrite={false}
        />
      </mesh>
      {selected && (
        <mesh rotation={[Math.PI / 2, 0, 0]} raycast={() => {}}>
          <torusGeometry args={[radius * 1.7, 0.015, 8, 64]} />
          <meshBasicMaterial color={color} />
        </mesh>
      )}
    </group>
  );
}
const Starfield = memo(function Starfield() {
  const positions = useMemo(() => {
    let seed = 71;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    return new Float32Array(
      Array.from({ length: 2400 }, () => (random() - 0.5) * 240),
    );
  }, []);
  return (
    <points raycast={() => {}}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.1}
        color="#aab9df"
        transparent
        opacity={0.7}
        sizeAttenuation
      />
    </points>
  );
});
function ConnectionLines({
  nodes,
  edges,
}: {
  nodes: IdeaNode[];
  edges: { sourceId: string; targetId: string }[];
}) {
  const positions = useMemo(() => {
    const list: number[] = [];
    for (const e of edges) {
      const a = nodes.find((n) => n.id === e.sourceId),
        b = nodes.find((n) => n.id === e.targetId);
      if (a && b)
        list.push(
          ...vector(a.position).toArray(),
          ...vector(b.position).toArray(),
        );
    }
    return new Float32Array(list);
  }, [nodes, edges]);
  return (
    <lineSegments raycast={() => {}}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color="#8190b2" transparent opacity={0.45} />
    </lineSegments>
  );
}
function Orbits({ nodes }: { nodes: IdeaNode[] }) {
  return (
    <>
      {nodes
        .filter((p) => nodes.some((n) => n.parentId === p.id))
        .map((p) => (
          <Orbit
            key={p.id}
            parent={p}
            childrenNodes={nodes.filter((n) => n.parentId === p.id)}
          />
        ))}
    </>
  );
}
function Orbit({
  parent,
  childrenNodes,
}: {
  parent: IdeaNode;
  childrenNodes: IdeaNode[];
}) {
  const positions = useMemo(() => {
    const center = vector(parent.position),
      radius =
        childrenNodes.reduce(
          (s, n) => s + vector(n.position).distanceTo(center),
          0,
        ) / childrenNodes.length;
    const list: number[] = [];
    for (let i = 0; i < 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      list.push(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    }
    return new Float32Array(list);
  }, [parent, childrenNodes]);
  return (
    <lineLoop position={vector(parent.position)} raycast={() => {}}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial
        color={planetColors[parent.color]}
        transparent
        opacity={0.12}
      />
    </lineLoop>
  );
}

function ProjectedLabels({
  nodes,
  labels,
}: {
  nodes: IdeaNode[];
  labels: React.RefObject<Map<string, HTMLDivElement>>;
}) {
  const { camera, size } = useThree();
  const point = new THREE.Vector3(),
    direction = new THREE.Vector3(),
    delta = new THREE.Vector3();
  useFrame(() => {
    camera.getWorldDirection(direction);
    for (const n of nodes) {
      const el = labels.current.get(n.id);
      if (!el) continue;
      const p = vector(n.position);
      p.y -= n.parentId ? 0.68 : 1.02;
      delta.copy(p).sub(camera.position);
      point.copy(p).project(camera);
      const visible =
        delta.dot(direction) > 0 &&
        Math.abs(point.x) < 1.3 &&
        Math.abs(point.y) < 1.3;
      el.style.display = visible ? "block" : "none";
      el.style.transform =
        "translate(" +
        ((point.x + 1) * size.width) / 2 +
        "px," +
        ((-point.y + 1) * size.height) / 2 +
        "px) translateX(-50%)";
      el.dataset.detailed = String(delta.length() < 20);
    }
  });
  return null;
}
