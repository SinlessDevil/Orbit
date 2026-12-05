import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { Focus, Plus, Minus, Sparkle } from "lucide-react";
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
  AmbientClock,
  Asteroids,
  SpaceDust,
  useAmbientActive,
} from "./SpaceAmbient";
import { CameraRig, type CameraAction } from "./SpaceCamera";
import { Planet } from "./SpacePlanet";
import {
  galleryItems,
  ProjectedLabels,
  SpaceLabelLayer,
  vector,
} from "./SpaceLabels";
import { BranchParticles, GlowLines, type SceneEdge } from "./SpaceEffects";
import { StarVisuals } from "./SpaceStars";
interface Props {
  nodes: IdeaNode[];
  links: IdeaLink[];
  attachments: IdeaAttachment[];
  rootId: string;
  selectedId: string | null;
  camera: CameraView | null;
  focus: { id: string; revision: number } | null;
  /** Changes after Arrange or its undo: the camera fits the new layout. */
  fitRevision?: number;
  onSelect: (id: string) => void;
  onEnter: (id: string) => void;
  onMove: (id: string, p: Position3) => Promise<unknown>;
  onCamera: (camera: CameraView) => void;
  onFallback: () => void;
}
export function SpaceCanvas3D(props: Props) {
  const t = useTranslator(),
    [action, setAction] = useState<CameraAction>({ type: "fit", revision: 0 }),
    // Living space (ambient motion) is View state; on by default.
    [live, setLive] = useState(true),
    labels = useRef(new Map<string, HTMLDivElement>()),
    images = useRef(new Map<string, HTMLDivElement>()),
    gallery = useMemo(
      () => galleryItems(props.nodes, props.attachments),
      [props.nodes, props.attachments],
    );
  useEffect(() => {
    if (props.fitRevision)
      setAction((a) => ({ type: "fit", revision: a.revision + 1 }));
  }, [props.fitRevision]);
  const ambient = useAmbientActive(live);
  return (
    <div className="world-space-canvas" data-testid="space-3d">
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
          <AmbientClock active={ambient} />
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
      <div className="world-camera-controls">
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
        <button
          type="button"
          aria-pressed={live}
          title={t("Живой космос: пыль, астероиды и мерцание звёзд")}
          onClick={() => setLive((v) => !v)}
        >
          <Sparkle size={15} />
          {t("Живой космос")}
        </button>
      </div>
      <div className="world-navigation-hint">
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
      <div className="world-3d-error">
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
    controls = useRef<ComponentRef<typeof OrbitControls>>(null),
    positions = useRef(new Map<string, THREE.Vector3>());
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
      <SpaceDust center={cluster.center} radius={cluster.radius} />
      <Asteroids center={cluster.center} radius={cluster.radius} />
      {props.selectedId && (
        <BranchParticles edges={hierarchy.filter((e) => e.strength === 1)} />
      )}
      <GlowLines edges={hierarchy} />
      <GlowLines edges={extra} dashed />
      <StarVisuals
        nodes={props.nodes}
        rootId={props.rootId}
        hubs={hubs}
        selectedId={props.selectedId}
        positions={positions}
      />
      {props.nodes.map((n) => (
        <Planet
          key={n.id}
          node={n}
          root={n.id === props.rootId}
          hub={hubs.has(n.id)}
          positions={positions}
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
