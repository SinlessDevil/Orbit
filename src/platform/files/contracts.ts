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
