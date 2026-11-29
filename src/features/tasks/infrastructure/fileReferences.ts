import type { DatabaseSync } from "node:sqlite";
export function taskFileReferences(db: DatabaseSync) {
  return (
    db
      .prepare("SELECT DISTINCT blobHash AS hash FROM attachments")
      .all() as unknown as { hash: string }[]
  ).map((r) => r.hash);
}
