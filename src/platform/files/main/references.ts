import type { DatabaseSync } from "node:sqlite";
export interface FileReferenceSource {
  references(db: DatabaseSync): readonly string[];
  validate(db: DatabaseSync): void;
}
export function referencedHashes(
  db: DatabaseSync,
  sources: readonly FileReferenceSource[],
) {
  return new Set(sources.flatMap((s) => [...s.references(db)]));
}
export function referencedFiles(
  db: DatabaseSync,
  sources: readonly FileReferenceSource[],
) {
  const hashes = referencedHashes(db, sources);
  return (
    db.prepare("SELECT * FROM blobs").all() as unknown as {
      hash: string;
      size: number;
      mime: string;
      hasPreview: number;
    }[]
  ).filter((row) => hashes.has(row.hash));
}
