// HTML layer over the 3D space: node labels and floating images, projected
// from node positions every rendered frame. Every label is shown, always in
// the same place right under its star (no jumping to avoid others), smaller
// the farther its star is; where labels overlap, the one nearer to the
// camera is drawn on top, and the selected star's label above all. View only: nothing here reads or writes
// idea data beyond the props it is given.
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
type Written = "display" | "detailed" | "zIndex" | "transform";
/** Values last written to each label, so a frame touches only what changed:
 *  every style write invalidates the label for the browser even when equal. */
const written = new WeakMap<HTMLElement, Partial<Record<Written, string>>>();
function write(el: HTMLElement, key: Written, value: string) {
  let last = written.get(el);
  if (!last) written.set(el, (last = {}));
  if (last[key] === value) return;
  last[key] = value;
  if (key === "detailed") el.dataset.detailed = value;
  else el.style[key] = value;
}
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
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  useFrame(() => {
    camera.getWorldDirection(direction);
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
      write(el, "display", visible ? "block" : "none");
      if (!visible) continue;
      const distance = delta.length();
      write(el, "detailed", String(distance < 20));
      // Nearer labels on top; the selected one above every other label.
      write(
        el,
        "zIndex",
        String(
          n.id === selectedId
            ? 4000
            : 2000 + Math.max(0, 1000 - Math.round(distance * 5)),
        ),
      );
      // Depth: a farther star's label is smaller (never moved or hidden).
      const scale = Math.min(
        1,
        Math.max(n.parentId ? 0.55 : 0.75, 22 / distance),
      );
      write(
        el,
        "transform",
        "translate(" +
          (((point.x + 1) * size.width) / 2).toFixed(1) +
          "px," +
          (((-point.y + 1) * size.height) / 2).toFixed(1) +
          "px) translateX(-50%) scale(" +
          scale.toFixed(3) +
          ")",
      );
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
      write(el, "display", visible ? "block" : "none");
      if (!visible) continue;
      const scale = Math.min(1.1, Math.max(0.3, 12 / distance));
      write(
        el,
        "transform",
        "translate(" +
          (((point.x + 1) * size.width) / 2).toFixed(1) +
          "px," +
          (((-point.y + 1) * size.height) / 2).toFixed(1) +
          "px) translate(-50%,-50%) scale(" +
          scale.toFixed(3) +
          ")",
      );
      write(el, "zIndex", String(1000 - Math.round(distance * 5)));
    }
  });
  return null;
}
