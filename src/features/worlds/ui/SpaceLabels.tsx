// HTML layer over the 3D space: node labels and floating images, projected
// from node positions every rendered frame. Labels never overlap: when two
// collide, the more important one keeps its place (selected, root, hub, then
// nearer to the camera): an important label moves below or above its star,
// a colliding leaf label is hidden until there is room again. View only:
// nothing here reads or writes idea data beyond the props it is given.
import { useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { IdeaAttachment, IdeaNode, Position3 } from "../contracts";
import { documentText } from "../domain/rules";
import { thumbnailUrl } from "../../../platform/files/presentation/media";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { planetColors } from "./palette";

export const vector = (p: Position3, target = new THREE.Vector3()) =>
  target.set(p.x / 50, -p.y / 50, p.z / 50);

const MAX_GALLERY = 8;
/** Image attachments of each node, placed around it in space (golden-angle spiral). */
export function galleryItems(nodes: IdeaNode[], attachments: IdeaAttachment[]) {
  const hubs = new Set(nodes.map((n) => n.parentId).filter(Boolean));
  return nodes.flatMap((n) => {
    const images = attachments
      .filter((a) => a.nodeId === n.id && thumbnailUrl(a.hash, a))
      .sort((a, b) => Number(b.id === n.coverId) - Number(a.id === n.coverId))
      .slice(0, MAX_GALLERY);
    const base = !n.parentId ? 1.9 : hubs.has(n.id) ? 1.5 : 1.15;
    return images.map((a, i) => {
      const angle = i * 2.39996 + n.id.charCodeAt(0),
        radius = base + 0.32 * Math.sqrt(i);
      return {
        id: a.id,
        nodeId: n.id,
        src: thumbnailUrl(a.hash, a)!,
        name: a.name,
        cover: a.id === n.coverId,
        offset: new THREE.Vector3(
          Math.cos(angle) * radius,
          Math.sin(angle) * radius,
          ((i % 3) - 1) * 0.25,
        ),
      };
    });
  });
}
export type GalleryItem = ReturnType<typeof galleryItems>[number];

type ElementMap = RefObject<Map<string, HTMLDivElement>>;
const register =
  (map: ElementMap, id: string) => (el: HTMLDivElement | null) => {
    if (el) map.current.set(id, el);
    else map.current.delete(id);
  };

/** DOM of labels and images; positioned by <ProjectedLabels> in the canvas. */
export function SpaceLabelLayer({
  nodes,
  gallery,
  selectedId,
  labels,
  images,
  onSelect,
  onEnter,
}: {
  nodes: IdeaNode[];
  gallery: GalleryItem[];
  selectedId: string | null;
  labels: ElementMap;
  images: ElementMap;
  onSelect: (id: string) => void;
  onEnter: (id: string) => void;
}) {
  const t = useTranslator();
  const parents = new Set(nodes.map((n) => n.parentId).filter(Boolean));
  return (
    <div className="world-label-layer">
      {gallery.map((g) => (
        <div
          key={g.id}
          ref={register(images, g.id)}
          className={"world-floating-image" + (g.cover ? " cover" : "")}
        >
          <img
            src={g.src}
            alt={g.name}
            title={g.name}
            draggable={false}
            onClick={() => onSelect(g.nodeId)}
          />
        </div>
      ))}
      {nodes.map((n) => {
        const hub = !n.parentId || parents.has(n.id);
        return (
          <div
            key={n.id}
            ref={register(labels, n.id)}
            className="world-projected-label"
            style={
              {
                "--planet-color": planetColors[n.color],
              } as React.CSSProperties
            }
          >
            <button
              type="button"
              className={
                "world-planet-label " +
                (hub ? "hub " : "") +
                (!n.parentId ? "root " : "") +
                (n.id === selectedId ? "selected" : "")
              }
              aria-label={t("Открыть узел ") + n.title}
              title={n.title}
              onClick={() => onSelect(n.id)}
              onDoubleClick={() => onEnter(n.id)}
            >
              <strong>{n.title}</strong>
              {n.id === selectedId && documentText(n.document) && (
                <span>{documentText(n.document).slice(0, 105)}</span>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}

interface Placed {
  x: number;
  y: number;
  w: number;
  h: number;
}
const overlaps = (a: Placed, b: Placed, gap: number) =>
  a.x < b.x + b.w + gap &&
  b.x < a.x + a.w + gap &&
  a.y < b.y + b.h + gap &&
  b.y < a.y + a.h + gap;

/** Projects labels and images onto the canvas each rendered frame. */
export function ProjectedLabels({
  nodes,
  selectedId,
  labels,
  gallery,
  images,
}: {
  nodes: IdeaNode[];
  selectedId: string | null;
  labels: ElementMap;
  gallery: GalleryItem[];
  images: ElementMap;
}) {
  const { camera, size } = useThree();
  const point = useRef(new THREE.Vector3()).current,
    direction = useRef(new THREE.Vector3()).current,
    delta = useRef(new THREE.Vector3()).current,
    scratch = useRef(new THREE.Vector3()).current;
  // Derived once per data change, not per frame (no garbage while animating).
  const parents = useMemo(
      () => new Set(nodes.map((n) => n.parentId).filter(Boolean)),
      [nodes],
    ),
    byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  useFrame(() => {
    camera.getWorldDirection(direction);
    const candidates: {
      el: HTMLDivElement;
      x: number;
      y: number;
      w: number;
      h: number;
      rank: number;
      distance: number;
    }[] = [];
    const offscreen: HTMLDivElement[] = [];
    // Pass 1: project and measure (reads only, one layout per frame).
    for (const n of nodes) {
      const el = labels.current.get(n.id);
      if (!el) continue;
      const p = vector(n.position, scratch);
      p.y -= n.parentId ? 0.68 : 1.02;
      delta.copy(p).sub(camera.position);
      point.copy(p).project(camera);
      const visible =
        delta.dot(direction) > 0 &&
        Math.abs(point.x) < 1.3 &&
        Math.abs(point.y) < 1.3;
      if (!visible) {
        offscreen.push(el);
        continue;
      }
      const w = el.offsetWidth || 24 + n.title.length * 7,
        h = el.offsetHeight || 28;
      candidates.push({
        el,
        x: ((point.x + 1) * size.width) / 2,
        y: ((-point.y + 1) * size.height) / 2,
        w,
        h,
        rank:
          n.id === selectedId ? 0 : !n.parentId ? 1 : parents.has(n.id) ? 2 : 3,
        distance: delta.length(),
      });
    }
    for (const el of offscreen) el.style.display = "none";
    // Pass 2: place the most important labels first, hide colliding ones.
    candidates.sort((a, b) => a.rank - b.rank || a.distance - b.distance);
    const placed: Placed[] = [];
    for (const c of candidates) {
      // Root, hubs and the selection always stay: on a collision they move
      // below, then above their star. Only leaf labels give way entirely.
      const offsets = c.rank <= 2 ? [0, c.h + 6, -2 * c.h - 30] : [0];
      let dy: number | null = null;
      for (const o of offsets) {
        const box = { x: c.x - c.w / 2, y: c.y + o, w: c.w, h: c.h };
        if (!placed.some((p) => overlaps(box, p, 4))) {
          dy = o;
          placed.push(box);
          break;
        }
      }
      const free = dy !== null || c.rank <= 2;
      if (dy === null && c.rank <= 2) {
        dy = 0;
        placed.push({ x: c.x - c.w / 2, y: c.y, w: c.w, h: c.h });
      }
      c.el.style.display = "block";
      c.el.dataset.hidden = String(!free);
      c.el.dataset.detailed = String(c.distance < 20);
      c.el.style.transform =
        "translate(" + c.x + "px," + (c.y + (dy ?? 0)) + "px) translateX(-50%)";
    }
    for (const g of gallery) {
      const el = images.current.get(g.id),
        n = byId.get(g.nodeId);
      if (!el || !n) continue;
      const p = vector(n.position, scratch).add(g.offset);
      delta.copy(p).sub(camera.position);
      point.copy(p).project(camera);
      const distance = delta.length(),
        visible =
          delta.dot(direction) > 0 &&
          distance < 160 &&
          Math.abs(point.x) < 1.2 &&
          Math.abs(point.y) < 1.2;
      el.style.display = visible ? "block" : "none";
      if (!visible) continue;
      const scale = Math.min(1.1, Math.max(0.3, 12 / distance));
      el.style.transform =
        "translate(" +
        ((point.x + 1) * size.width) / 2 +
        "px," +
        ((-point.y + 1) * size.height) / 2 +
        "px) translate(-50%,-50%) scale(" +
        scale.toFixed(3) +
        ")";
      el.style.zIndex = String(1000 - Math.round(distance * 5));
    }
  });
  return null;
}
