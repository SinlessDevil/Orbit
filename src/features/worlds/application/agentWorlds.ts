// Agent use cases of Worlds: a whole world from a tree of stars, branches
// added under a star, cross links named by star title, all through the
// ordinary Worlds commands in one transaction. The new stars are then laid
// out like "Arrange" (domain/layout.ts). Texts arrive as Markdown. Stars are
// not deleted by agents; worlds are archived.
import type { WorldsService } from "./service";
import type { NodeColor, WorldSnapshot } from "../contracts";
import { layoutBranches } from "../domain/layout";
import { markdownToDocument } from "../../../platform/text/markdownToDocument";
import { explicitLink } from "../../../platform/links/markdownLinks";

export interface StarPlan {
  title: string;
  text?: string;
  color?: NodeColor;
  children?: StarPlan[];
}
export interface LinkPlan {
  /** Star titles (or ids) in this world. */
  from: string;
  to: string;
  label?: string;
}

type Run = (input: unknown) => string[];

/** Creates the stars depth first (a star, its branch, then the next star),
 *  with a stack instead of recursion. */
function addTree(
  run: Run,
  spaceId: string,
  parentId: string,
  stars: readonly StarPlan[],
  made: { id: string; title: string }[],
) {
  const pending: { star: StarPlan; parentId: string }[] = [];
  const later = (list: readonly StarPlan[], parentId: string) => {
    for (let i = list.length - 1; i >= 0; i--)
      pending.push({ star: list[i], parentId });
  };
  later(stars, parentId);
  while (pending.length) {
    const { star, parentId } = pending.pop()!;
    const id = run({
      type: "node.create",
      spaceId,
      parentId,
      title: star.title,
    })[0];
    made.push({ id, title: star.title });
    const patch: Record<string, unknown> = {};
    if (star.text?.trim())
      patch.document = markdownToDocument(star.text, { link: explicitLink });
    if (star.color) patch.color = star.color;
    if (Object.keys(patch).length) run({ type: "node.update", id, ...patch });
    later(star.children ?? [], id);
  }
}

function addLinks(
  run: Run,
  read: () => WorldSnapshot,
  spaceId: string,
  links: readonly LinkPlan[],
) {
  const nodes = read().nodes.filter((n) => n.spaceId === spaceId);
  const find = (key: string) => {
    const k = key.trim().toLocaleLowerCase();
    const node =
      nodes.find((n) => n.id === key) ??
      nodes.find((n) => n.title.trim().toLocaleLowerCase() === k);
    if (!node) throw new Error("Звезда не найдена: " + key);
    return node.id;
  };
  for (const link of links)
    run({
      type: "link.create",
      sourceId: find(link.from),
      targetId: find(link.to),
      ...(link.label?.trim() ? { label: link.label.trim().slice(0, 80) } : {}),
    });
}

/** Lays the world out like "Arrange" (the main star keeps its place). */
function arrange(run: Run, read: () => WorldSnapshot, spaceId: string) {
  const positions = layoutBranches(
    read().nodes.filter((n) => n.spaceId === spaceId),
  );
  if (positions.length) run({ type: "nodes.move", spaceId, positions });
}

export function createWorld(
  worlds: WorldsService,
  plan: {
    title: string;
    text?: string;
    stars?: StarPlan[];
    links?: LinkPlan[];
  },
) {
  return worlds.batch((run, read) => {
    const [spaceId, rootId] = run({ type: "space.create", title: plan.title });
    if (plan.text?.trim())
      run({
        type: "node.update",
        id: rootId,
        document: markdownToDocument(plan.text, { link: explicitLink }),
      });
    const made: { id: string; title: string }[] = [];
    addTree(run, spaceId, rootId, plan.stars ?? [], made);
    addLinks(run, read, spaceId, plan.links ?? []);
    arrange(run, read, spaceId);
    return { worldId: spaceId, rootId, stars: made.length };
  });
}

/** Branches under a star of an existing world, then links and layout. */
export function addStars(
  worlds: WorldsService,
  parentId: string,
  stars: readonly StarPlan[],
  links: readonly LinkPlan[] = [],
) {
  return worlds.batch((run, read) => {
    const parent = read().nodes.find((n) => n.id === parentId);
    if (!parent) throw new Error("Звезда не найдена.");
    const made: { id: string; title: string }[] = [];
    addTree(run, parent.spaceId, parent.id, stars, made);
    addLinks(run, read, parent.spaceId, links);
    arrange(run, read, parent.spaceId);
    return { stars: made };
  });
}

/** Links between existing stars of one world (by id or title). */
export function linkStars(
  worlds: WorldsService,
  worldId: string,
  links: readonly LinkPlan[],
) {
  return worlds.batch((run, read) => {
    if (!read().spaces.some((s) => s.id === worldId))
      throw new Error("Мир не найден.");
    addLinks(run, read, worldId, links);
    return { ok: true };
  });
}

export function changeStar(
  worlds: WorldsService,
  starId: string,
  change: {
    title?: string;
    text?: string;
    color?: NodeColor;
    parentId?: string;
  },
) {
  return worlds.batch((run, read) => {
    const star = read().nodes.find((n) => n.id === starId);
    if (!star) throw new Error("Звезда не найдена.");
    const patch: Record<string, unknown> = {};
    if (change.title !== undefined) patch.title = change.title;
    if (change.text !== undefined)
      patch.document = markdownToDocument(change.text, { link: explicitLink });
    if (change.color !== undefined) patch.color = change.color;
    if (Object.keys(patch).length)
      run({ type: "node.update", id: starId, ...patch });
    if (change.parentId && change.parentId !== star.parentId) {
      run({ type: "node.reparent", id: starId, parentId: change.parentId });
      arrange(run, read, star.spaceId);
    }
    return { ok: true };
  });
}
