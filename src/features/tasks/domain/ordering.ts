// Pure ordering rules for lists, cards and checklist items.
// No React, SQLite or Electron here: positions are the index in the returned array.

/**
 * Inserts `movedId` among `others` (already sorted, without `movedId`) at `index`.
 * An index past the end appends. Returns the full new order.
 */
export function placeAt(
  others: readonly string[],
  movedId: string,
  index: number,
): string[] {
  if (!Number.isInteger(index) || index < 0)
    throw new RangeError("index must be a non-negative integer");
  const order = others.filter((id) => id !== movedId);
  order.splice(Math.min(index, order.length), 0, movedId);
  return order;
}

/**
 * Index to send to `card.move` when a dragged card is dropped.
 * `targetIds` is the target list's active card order and may include the dragged
 * card. Dropping on a card uses that card's index in this full order, so moving
 * down a list lands after the card and moving up lands before it (sortable
 * semantics). Dropping on the list itself appends.
 */
export function dropIndex(
  targetIds: readonly string[],
  draggedId: string,
  overCardId: string | null,
): number {
  if (overCardId === null)
    return targetIds.filter((id) => id !== draggedId).length;
  return Math.max(0, targetIds.indexOf(overCardId));
}

/** Card order of every list on a board while a card is being dragged. */
export type BoardOrder = Readonly<Record<string, readonly string[]>>;

/**
 * Moves `cardId` within a drag's board order next to `overCardId` in
 * `targetListId` (or to the end of that list when `overCardId` is null).
 * `below` places it after the card it hovers in another list. The order holds
 * every active card, also those a board filter hides, so hidden cards keep
 * their places and the result is the order to commit. Returns `order` itself
 * when nothing changes.
 */
export function moveInOrder(
  order: BoardOrder,
  cardId: string,
  targetListId: string,
  overCardId: string | null,
  below = false,
): BoardOrder {
  const target = order[targetListId];
  const sourceListId = Object.keys(order).find((list) =>
    order[list].includes(cardId),
  );
  if (!target || !sourceListId || overCardId === cardId) return order;
  let index = overCardId === null ? target.length : target.indexOf(overCardId);
  if (index < 0) return order;
  if (sourceListId !== targetListId && overCardId !== null && below) index++;
  const next: Record<string, readonly string[]> = {
    ...order,
    [sourceListId]: order[sourceListId].filter((id) => id !== cardId),
  };
  next[targetListId] = placeAt(next[targetListId], cardId, index);
  return sameBoardOrder(next, order) ? order : next;
}

/** Two board orders hold the same lists with the same cards in the same order. */
export function sameBoardOrder(a: BoardOrder, b: BoardOrder): boolean {
  const lists = Object.keys(a);
  return (
    lists.length === Object.keys(b).length &&
    lists.every(
      (list) =>
        b[list] !== undefined && a[list].join("\n") === b[list].join("\n"),
    )
  );
}
