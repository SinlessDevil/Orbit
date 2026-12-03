// The legacy window.workspace bridge: Tasks commands plus shell services
// (files, storage, backup, close handshake). Task types live in Tasks.
import type {
  TasksCommandInput,
  TasksCommandName,
} from "../features/tasks/contracts";
import type { Snapshot } from "../features/tasks/model";
import type { DataUsage, StorageStats } from "../platform/files/contracts";
export interface Bridge {
  load(): Promise<Snapshot>;
  mutate<K extends TasksCommandName>(
    operation: K,
    payload: TasksCommandInput<K>,
  ): Promise<Snapshot>;
  addFiles(cardId: string): Promise<Snapshot | null>;
  dropFiles(cardId: string, files: File[]): Promise<Snapshot>;
  pasteImage(cardId: string): Promise<Snapshot | null>;
  openAttachment(id: string): Promise<void>;
  openExternal(url: string): Promise<void>;
  storage(): Promise<StorageStats>;
  openDataFolder(): Promise<void>;
  cleanStorage(): Promise<StorageStats>;
  /** The data folder by category (Settings, Data). */
  dataUsage(): Promise<DataUsage>;
  /** Clears card events, note versions and design save history. */
  clearHistory(): Promise<DataUsage>;
  /** Clears previews and opened copies; previews are rebuilt. */
  clearCache(): Promise<DataUsage>;
  deleteBackups(names: string[]): Promise<DataUsage>;
  backup(): Promise<string | null>;
  restore(): Promise<boolean>;
  onClosing(callback: () => Promise<void>): () => void;
}
declare global {
  interface Window {
    workspace: Bridge;
  }
}
