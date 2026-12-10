export interface ImportedFile {
  hash: string;
  name: string;
  size: number;
  mime: string;
  hasPreview: boolean;
}
export interface FileStoragePort {
  ingest(source: string, name?: string): Promise<ImportedFile>;
  open(file: ImportedFile): Promise<void>;
  pasteImage(): Promise<ImportedFile | null>;
}
/** Disk usage of the data folder, shown and cleaned in Settings. */
export interface StorageStats {
  dataPath: string;
  database: number;
  attachments: number;
  previews: number;
  runtime: number;
  backups: number;
  unused: number;
  unusedCount: number;
  total: number;
  attachmentCount: number;
}

/** The four sections, as the data overview names them. */
export type DataSection = "tasks" | "notes" | "worlds" | "design";
/** Files of one category: each stored file is counted once. */
export interface FileGroup {
  count: number;
  bytes: number;
}
export interface BackupFile {
  name: string;
  size: number;
  modifiedAt: string;
}
/**
 * The data folder split into what the user can keep apart: main data (files
 * of active items, templates included), archive and trash, history (card
 * events, note versions, design save history), unused files, reproducible
 * cache (previews, copies opened in other programs) and backups.
 */
export interface DataUsage {
  dataPath: string;
  total: number;
  /** The SQLite file: texts of every category together. */
  database: number;
  main: FileGroup;
  archive: FileGroup & { items: Record<DataSection, number> };
  history: FileGroup & { entries: Record<DataSection, number> };
  unused: FileGroup;
  cache: { previews: number; opened: number };
  /** Electron's own files and the error log; not cleaned here. */
  runtime: number;
  /** The Resources library (data/library): its own folders, not backed up. */
  library: number;
  backups: BackupFile[];
}
