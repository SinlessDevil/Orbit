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
