import {
  Component,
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
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { planetColors, spaceColors } from "./palette";
import { SpaceBackground } from "./SpaceBackground";
import {
  galleryItems,
  ProjectedLabels,
  SpaceLabelLayer,
  vector,
} from "./SpaceLabels";
import {
  ClusterNebula,
  GlowLines,
  GlowSprite,
  type SceneEdge,
} from "./SpaceEffects";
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
    labels = useRef(new Map<string, HTMLDivElement>()),
    images = useRef(new Map<string, HTMLDivElement>()),
    gallery = useMemo(
      () => galleryItems(props.nodes, props.attachments),
      [props.nodes, props.attachments],
    );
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
          <color attach="background" args={[spaceColors.background]} />
          <ambientLight intensity={1.3} />
          <directionalLight position={[3, 8, 10]} intensity={1.8} />
          <Scene {...props} action={action} />
          <ProjectedLabels
            nodes={props.nodes}
            selectedId={props.selectedId}
            labels={labels}
            gallery={gallery}
            images={images}
          />
        </Canvas>
      </SpaceError>
      <SpaceLabelLayer
        nodes={props.nodes}
        gallery={gallery}
        selectedId={props.selectedId}
        labels={labels}
        images={images}
        onSelect={props.onSelect}
        onEnter={props.onEnter}
      />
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
  const { hierarchy, extra, hubs, cluster } = useMemo(() => {
    const byId = new Map(props.nodes.map((n) => [n.id, n]));
    // Selected branch: the node, its ancestors up to the root and its children.
    const lit = new Set<string>();
    for (
      let n = props.selectedId ? byId.get(props.selectedId) : undefined;
      n;
      n = n.parentId ? byId.get(n.parentId) : undefined
    )
      lit.add(n.id);
    const selected = props.selectedId;
    const edge = (a: IdeaNode, b: IdeaNode): SceneEdge => ({
      from: vector(a.position),
      to: vector(b.position),
      color: planetColors[a.color],
      strength:
        !selected ||
        (lit.has(a.id) && lit.has(b.id)) ||
        a.id === selected ||
        b.id === selected
          ? 1
          : 0.32,
    });
    const hierarchy: SceneEdge[] = [],
      extra: SceneEdge[] = [];
    for (const n of props.nodes) {
      const parent = n.parentId ? byId.get(n.parentId) : undefined;
      if (parent) hierarchy.push(edge(parent, n));
    }
    for (const l of props.links) {
      const a = byId.get(l.sourceId),
        b = byId.get(l.targetId);
      if (a && b) extra.push(edge(a, b));
    }
    const hubs = new Set(props.nodes.map((n) => n.parentId).filter(Boolean));
    const box = new THREE.Box3().setFromPoints(
      props.nodes.map((n) => vector(n.position)),
    );
    const cluster = {
      center: box.isEmpty()
        ? new THREE.Vector3()
        : box.getCenter(new THREE.Vector3()),
      radius: box.isEmpty() ? 6 : box.getSize(new THREE.Vector3()).length() / 2,
    };
    return { hierarchy, extra, hubs, cluster };
  }, [props.nodes, props.links, props.selectedId]);
  return (
    <>
      <ClusterNebula center={cluster.center} radius={cluster.radius} />
      <GlowLines edges={hierarchy} />
      <GlowLines edges={extra} dashed />
      {props.nodes.map((n) => (
        <Planet
          key={n.id}
          node={n}
          selected={n.id === props.selectedId}
          root={n.id === props.rootId}
          hub={hubs.has(n.id)}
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
      <SpaceBackground />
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
  hub,
  onSelect,
  onEnter,
  onMove,
  onDragging,
}: {
  node: IdeaNode;
  selected: boolean;
  root: boolean;
  hub: boolean;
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
    radius = root ? 0.5 : hub ? 0.34 : 0.2,
    color = planetColors[node.color],
    core = useMemo(
      () =>
        "#" +
        new THREE.Color(color)
          .lerp(new THREE.Color("#ffffff"), 0.6)
          .getHexString(),
      [color],
    );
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
        {/* Invisible hit target keeps small stars easy to click and drag. */}
        <sphereGeometry args={[Math.max(radius, 0.42), 16, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh raycast={() => {}}>
        <sphereGeometry args={[radius * 0.62, 32, 24]} />
        <meshBasicMaterial color={core} />
      </mesh>
      <GlowSprite color={core} scale={radius * 3.4} opacity={0.95} />
      <GlowSprite
        color={color}
        scale={radius * (selected ? 14 : 11)}
        opacity={selected ? 0.95 : 0.75}
      />
      <GlowSprite
        color={color}
        scale={radius * 30}
        opacity={root ? 0.22 : hub ? 0.16 : 0.07}
      />
      {(root || hub || selected) && (
        <GlowSprite
          kind="ring"
          color={color}
          scale={radius * (selected ? 6.4 : 5.2)}
          opacity={selected ? 0.85 : 0.35}
        />
      )}
    </group>
  );
}
