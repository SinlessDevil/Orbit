import type { DesignDocument, DesignSnapshot } from "../contracts";
import type { ImportedFile } from "../../../platform/files/contracts";
export type { ImportedFile } from "../../../platform/files/contracts";

/** Persistence the Design use cases need; SQLite implements it. */
export interface DesignRepository {
  transaction<T>(operation: () => T): T;
  snapshot(): DesignSnapshot;
  get(id: string): DesignDocument;
  insert(document: DesignDocument, file: ImportedFile): void;
  update(
    id: string,
    patch: Partial<
      Pick<
        DesignDocument,
        "title" | "position" | "archivedAt" | "trashedAt" | "updatedAt"
      >
    >,
  ): void;
  /** Points the document at a new file (registers the blob). */
  setFile(id: string, file: ImportedFile, updatedAt: string): void;
  delete(ids: readonly string[]): void;
}

/** Design files in the shared storage. */
export interface DesignFilesPort {
  /** The bundled empty document, stored. */
  blank(): Promise<ImportedFile>;
  /** Stores bytes as a .fig file. */
  store(bytes: Uint8Array, name: string): Promise<ImportedFile>;
  /** Stores a file from disk (import). */
  ingest(path: string): Promise<ImportedFile>;
  read(hash: string): Promise<Uint8Array>;
  copyTo(hash: string, destination: string): Promise<void>;
}
