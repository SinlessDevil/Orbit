import type {
  DesignDocument,
  DesignSnapshot,
  DesignVersion,
} from "../contracts";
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
        | "title"
        | "fileHash"
        | "position"
        | "archivedAt"
        | "trashedAt"
        | "updatedAt"
      >
    >,
  ): void;
  /** Points the document at a new file (registers the blob). */
  setFile(id: string, file: ImportedFile, updatedAt: string): void;
  /** Removes the documents with their history. */
  delete(ids: readonly string[]): void;
  /** History of a document, newest first. */
  versions(documentId: string): DesignVersion[];
  /** Keeps a replaced file in the history and drops entries beyond `keep`. */
  addVersion(
    version: Omit<DesignVersion, "size" | "hasPreview">,
    keep: number,
  ): void;
  /** Marks that a stored file now has a picture in the shared previews. */
  markPreview(hash: string): void;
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
  /** Writes the picture a .fig carries into the shared previews; false if it has none. */
  extractPreview(hash: string): Promise<boolean>;
  copyTo(hash: string, destination: string): Promise<void>;
}
