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
