// Pure screen data of Resources: which items a search and the filters leave,
// grouped by pack as the grid shows them.
import type { ListedResourceItem } from "../contracts";

export type ResourceFilter = "all" | "loop" | "once" | "ui";
export type ResourceTab = "items" | "shared" | "instruction";

/** Every word of the query must appear in the name, pack or tags. */
export function matchesQuery(item: ListedResourceItem, query: string) {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [item.name, item.pack ?? "", ...item.tags]
    .join(" ")
    .toLocaleLowerCase();
  return words.every((w) => hay.includes(w));
}

export function visibleItems(
  items: readonly ListedResourceItem[],
  {
    query,
    filter,
    pack,
  }: { query: string; filter: ResourceFilter; pack: string },
) {
  return items.filter(
    (i) =>
      (filter === "all" ||
        (filter === "loop" && i.loop === true) ||
        (filter === "once" && i.loop === false) ||
        (filter === "ui" && i.ui === true)) &&
      (!pack || (i.pack ?? "") === pack) &&
      matchesQuery(i, query),
  );
}

/** Packs in name order; items without one form the last group (""). */
export function groupByPack(items: readonly ListedResourceItem[]) {
  const groups = new Map<string, ListedResourceItem[]>();
  for (const item of items) {
    const key = item.pack ?? "";
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (!a ? 1 : !b ? -1 : a.localeCompare(b)))
    .map(([pack, list]) => ({ pack, items: list }));
}

export function packsOf(items: readonly ListedResourceItem[]) {
  return [
    ...new Set(items.map((i) => i.pack).filter(Boolean) as string[]),
  ].sort((a, b) => a.localeCompare(b));
}

/** Tags with one more (trimmed; a repeat in any case is not added). */
export function withTag(tags: readonly string[], tag: string) {
  const clean = tag.trim();
  const key = clean.toLocaleLowerCase();
  return !clean || tags.some((t) => t.toLocaleLowerCase() === key)
    ? [...tags]
    : [...tags, clean];
}

/** What an agent is asked to do with an item (copied for the chat). */
export function agentRequest(
  item: ListedResourceItem,
  catalogTitle: string,
  t: (m: string, v?: Record<string, string>) => string,
) {
  return t(
    "Положи ресурс «{name}» из каталога «{catalog}» библиотеки Orbit в мой Unity-проект по инструкции каталога.",
    { name: item.name, catalog: catalogTitle },
  );
}
