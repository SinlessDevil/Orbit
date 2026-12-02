// Pure board selectors: what the board screen shows for a snapshot and filter.
// No React here, so these are unit-tested directly.
import type { Card, Snapshot } from "../../../shared/types";
import { documentText } from "../../../platform/text/document";

export interface BoardFilter {
  search: string;
  /** "all", "done" or any other value meaning "not done". */
  status: string;
  /** Label id, or "" for any label. */
  labelId: string;
}

export const activeLists = (data: Snapshot, boardId: string) =>
  data.lists.filter((l) => l.boardId === boardId && !l.archived);

export const boardLabels = (data: Snapshot, boardId: string) =>
  data.labels.filter((label) => label.boardId === boardId);

/** Cards that live on a list's board surface: not archived, not templates. */
export const activeCards = (data: Snapshot, listId: string) =>
  data.cards.filter((c) => c.listId === listId && !c.archived && !c.isTemplate);

export function cardMatches(
  card: Card,
  filter: BoardFilter,
  cardLabels: Snapshot["cardLabels"],
): boolean {
  const { search, status, labelId } = filter;
  if (status !== "all" && (status === "done" ? !card.done : card.done))
    return false;
  if (
    labelId &&
    !cardLabels.some((cl) => cl.cardId === card.id && cl.labelId === labelId)
  )
    return false;
  if (!search) return true;
  return [card.title, documentText(card.description)]
    .join(" ")
    .toLocaleLowerCase()
    .includes(search.toLocaleLowerCase());
}

export const visibleCards = (
  data: Snapshot,
  listId: string,
  filter: BoardFilter,
) =>
  activeCards(data, listId).filter((c) =>
    cardMatches(c, filter, data.cardLabels),
  );

/** Number of active cards on the board's active lists (ignores filters). */
export const boardTaskCount = (data: Snapshot, boardId: string) =>
  activeLists(data, boardId).reduce(
    (sum, list) => sum + activeCards(data, list.id).length,
    0,
  );
