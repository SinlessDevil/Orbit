// The window.workspace bridge: Tasks commands and card files. Shell services
// (links, storage, backup, close) are window.shell (shared/shell.ts).
import type {
  TasksCommandInput,
  TasksCommandName,
} from "../features/tasks/contracts";
import type { Snapshot } from "../features/tasks/model";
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
}
declare global {
  interface Window {
    workspace: Bridge;
  }
}
