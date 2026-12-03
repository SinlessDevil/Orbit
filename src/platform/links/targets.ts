// Pure readers over the shell's link targets: how a stored link looks now,
// and which targets match what the user typed after [[.
import type { LinkKind, LinkTarget, WorkspaceLinkTarget } from "./contracts";

export type LinkState = "ok" | "missing" | "archived" | "done";
/** Current title and state of a stored link; missing if the target is gone. */
export function resolveLink(
  targets: readonly WorkspaceLinkTarget[],
  kind: LinkKind,
  id: string,
  fallback: string,
): { title: string; state: LinkState } {
  const target = targets.find((x) => x.kind === kind && x.id === id);
  if (!target) return { title: fallback, state: "missing" };
  return {
    title: target.title,
    state: target.done ? "done" : target.archived ? "archived" : "ok",
  };
}
/** Live targets whose title contains the query, the item itself excluded. */
export function searchTargets(
  targets: readonly WorkspaceLinkTarget[],
  query: string,
  self?: LinkTarget,
  limit = 8,
) {
  const q = query.trim().toLocaleLowerCase();
  return targets
    .filter(
      (x) =>
        !x.archived &&
        !(self && x.kind === self.kind && x.id === self.id) &&
        x.title.toLocaleLowerCase().includes(q),
    )
    .slice(0, limit);
}
