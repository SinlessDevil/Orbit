// Branch layout for "Arrange": a 3D force layout in the manner of
// 3d-force-graph (d3-force-3d). Parent links act as springs whose length
// depends on depth, every node repels the others, spheres never overlap and
// a gentle pull keeps the cluster fairly flat towards the camera.
// Pure and deterministic: the same nodes give the same positions; the root
// stays where it is. Nothing here reads or writes storage.
import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceZ,
  type SimNode,
} from "d3-force-3d";
import type { IdeaNode, Position3 } from "../contracts";

const ROOT_LINK = 660,
  BRANCH_LINK = 340,
  TICKS = 320;

interface LayoutNode extends SimNode {
  depth: number;
  hub: boolean;
}

/** Small seeded generator so the layout does not depend on Math.random. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/** Whole units without -0 (stored coordinates compare exactly). */
const round = (v: number | undefined) => Math.round(v ?? 0) || 0;

/** New positions for every node of one space (the root keeps its place). */
export function layoutBranches(
  nodes: readonly IdeaNode[],
): { id: string; position: Position3 }[] {
  if (nodes.length < 2) return [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const depth = (n: IdeaNode): number => {
    let d = 0;
    for (
      let p = n.parentId ? byId.get(n.parentId) : undefined;
      p && d < 64;
      p = p.parentId ? byId.get(p.parentId) : undefined
    )
      d++;
    return d;
  };
  const parents = new Set(nodes.map((n) => n.parentId).filter(Boolean));
  const sim: LayoutNode[] = nodes.map((n) => ({
    id: n.id,
    x: n.position.x,
    y: n.position.y,
    z: n.position.z,
    depth: depth(n),
    hub: parents.has(n.id),
    // The root is pinned: the space does not drift away from its camera.
    ...(n.parentId
      ? {}
      : { fx: n.position.x, fy: n.position.y, fz: n.position.z }),
  }));
  const links = nodes
    .filter((n) => n.parentId && byId.has(n.parentId))
    .map((n) => ({ source: n.parentId!, target: n.id }));
  const simulation = forceSimulation(sim, 3)
    .stop()
    .randomSource(seeded(nodes.length * 7919 + 17))
    .force(
      "link",
      forceLink<
        LayoutNode,
        { source: string | LayoutNode; target: string | LayoutNode }
      >(links)
        .id((n) => n.id)
        .distance((l) =>
          typeof l.source === "object" && l.source.depth === 0
            ? ROOT_LINK
            : BRANCH_LINK,
        )
        .strength(0.9),
    )
    .force(
      "charge",
      forceManyBody<LayoutNode>()
        .strength((n) => (n.depth === 0 ? -3200 : n.hub ? -1900 : -800))
        .distanceMax(4000),
    )
    .force(
      "collide",
      forceCollide<LayoutNode>()
        .radius((n) => (n.depth === 0 ? 270 : n.hub ? 210 : 140))
        .iterations(2),
    )
    .force("flat", forceZ<LayoutNode>(0).strength(0.06));
  simulation.tick(TICKS);
  return simulation.nodes().map((n) => ({
    id: n.id,
    position: {
      x: round(n.x),
      y: round(n.y),
      z: round(n.z),
    },
  }));
}
