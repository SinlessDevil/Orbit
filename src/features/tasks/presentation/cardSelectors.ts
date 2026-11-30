// Pure card-editor selectors. No React; unit-tested directly.
import type { Snapshot } from "../../../shared/types";

export interface JournalEntry {
  id: string;
  kind: "comment" | "event";
  message: string;
  createdAt: string;
}

/** Personal notes and system events of a card, newest first. */
export function cardJournal(data: Snapshot, cardId: string): JournalEntry[] {
  return [
    ...data.comments
      .filter((c) => c.cardId === cardId)
      .map((c) => ({
        id: c.id,
        kind: "comment" as const,
        message: c.text,
        createdAt: c.createdAt,
      })),
    ...data.activity
      .filter((a) => a.cardId === cardId)
      .map((a) => ({
        id: a.id,
        kind: "event" as const,
        message: a.message,
        createdAt: a.createdAt,
      })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function checklistProgress(data: Snapshot, checklistId: string) {
  const items = data.items.filter((i) => i.checklistId === checklistId);
  const done = items.filter((i) => i.done).length;
  return {
    items,
    done,
    percent: items.length ? Math.round((done / items.length) * 100) : 0,
  };
}

/** Labels assigned to a card, in assignment order, skipping dangling links. */
export const cardLabels = (data: Snapshot, cardId: string) =>
  data.cardLabels
    .filter((cl) => cl.cardId === cardId)
    .map((cl) => data.labels.find((l) => l.id === cl.labelId))
    .filter((l): l is Snapshot["labels"][number] => Boolean(l));
