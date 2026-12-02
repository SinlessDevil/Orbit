// Pure card-editor selectors. No React; unit-tested directly.
import type { Card, Snapshot } from "../../../shared/types";
import { documentText } from "../../../platform/text/document";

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

/** What a card tile shows: cover, labels, checklist progress and indicators. */
export function cardSummary(data: Snapshot, card: Card, now: Date) {
  const attachments = data.attachments.filter((a) => a.cardId === card.id);
  const checklistIds = new Set(
    data.checklists.filter((c) => c.cardId === card.id).map((c) => c.id),
  );
  const items = data.items.filter((i) => checklistIds.has(i.checklistId));
  const hasDescription = documentText(card.description).trim().length > 0;
  return {
    cover: attachments.find((a) => a.id === card.coverId),
    labels: cardLabels(data, card.id),
    attachmentCount: attachments.length,
    checklistTotal: items.length,
    checklistDone: items.filter((i) => i.done).length,
    hasDescription,
    /** Due date has passed (end of that day, local time). */
    overdue: card.due ? new Date(card.due + "T23:59:59") < now : false,
    dueSoon: card.due
      ? new Date(card.due + "T23:59:59").getTime() >= now.getTime() &&
        new Date(card.due + "T23:59:59").getTime() - now.getTime() <= 86_400_000
      : false,
    hasIndicators:
      hasDescription ||
      items.length > 0 ||
      attachments.length > 0 ||
      !!card.due,
  };
}
