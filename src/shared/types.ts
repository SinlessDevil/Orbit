// The legacy window.workspace bridge: Tasks commands plus shell services
// (files, storage, backup, close handshake). Task types live in Tasks.
import type {
  TasksCommandInput,
  TasksCommandName,
} from "../features/tasks/contracts";
import type { Snapshot } from "../features/tasks/model";
import type { StorageStats } from "../platform/files/contracts";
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
  backup(): Promise<string | null>;
  restore(): Promise<boolean>;
  onClosing(callback: () => Promise<void>): () => void;
}
declare global {
  interface Window {
    workspace: Bridge;
  }
}
