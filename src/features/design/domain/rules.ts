// Pure Design rules: document states, order and titles.
import type { DesignDocument } from "../contracts";

export type DesignState = "active" | "archived" | "trashed";
/** Trash wins over archive: a trashed document keeps archivedAt for restore. */
export function designState(
  d: Pick<DesignDocument, "archivedAt" | "trashedAt">,
): DesignState {
  return d.trashedAt ? "trashed" : d.archivedAt ? "archived" : "active";
}
/** Position that puts a new document above every existing one. */
export function topPosition(
  documents: readonly Pick<DesignDocument, "position">[],
) {
  return documents.length
    ? Math.min(...documents.map((d) => d.position)) - 1
    : 0;
}
/** A save keeps the replaced file in the history at most this often. */
export const VERSION_INTERVAL_MINUTES = 10;
/** History kept per document; older entries are dropped. */
export const VERSIONS_PER_DOCUMENT = 30;
/** Whether a save should keep the replaced file: none kept yet, or the last
 *  kept one is older than the interval. */
export function needsVersion(lastVersionAt: string | null, now: string) {
  return (
    !lastVersionAt ||
    Date.parse(now) - Date.parse(lastVersionAt) >=
      VERSION_INTERVAL_MINUTES * 60 * 1000
  );
}
/** Newest edit first, then custom order. */
export function byRecent(a: DesignDocument, b: DesignDocument) {
  return b.updatedAt.localeCompare(a.updatedAt) || a.position - b.position;
}
/** A document title from an imported file name. */
export function titleFromFileName(name: string) {
  const title = name.replace(/\.(fig|pen)$/i, "").trim();
  return (title || "Design").slice(0, 200);
}
