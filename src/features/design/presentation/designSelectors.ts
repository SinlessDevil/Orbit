// Screen data of the Design list: views, their documents and counters.
import type { DesignDocument } from "../contracts";
import { byRecent, designState, type DesignState } from "../domain/rules";

export type DesignView = "all" | "archive" | "trash";
const stateOf: Record<DesignView, DesignState> = {
  all: "active",
  archive: "archived",
  trash: "trashed",
};
/** Documents of a view, newest edit first, filtered by a title query. */
export function documentsIn(
  documents: readonly DesignDocument[],
  view: DesignView,
  query = "",
) {
  const q = query.trim().toLocaleLowerCase();
  return documents
    .filter(
      (d) =>
        designState(d) === stateOf[view] &&
        (!q || d.title.toLocaleLowerCase().includes(q)),
    )
    .sort(byRecent);
}
export function viewCounts(documents: readonly DesignDocument[]) {
  const counts: Record<DesignView, number> = { all: 0, archive: 0, trash: 0 };
  for (const d of documents) {
    const state = designState(d);
    counts[
      state === "active" ? "all" : state === "archived" ? "archive" : "trash"
    ]++;
  }
  return counts;
}
