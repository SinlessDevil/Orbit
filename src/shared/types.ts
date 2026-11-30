import type {
  TasksCommandInput,
  TasksCommandName,
} from "../features/tasks/contracts";
export interface Board {
  id: string;
  title: string;
  favorite: boolean;
  archived: boolean;
  createdAt: string;
}
export interface BoardList {
  id: string;
  boardId: string;
  title: string;
  position: number;
  archived: boolean;
}
export interface Card {
  id: string;
  listId: string;
  title: string;
  description: string;
  position: number;
  done: boolean;
  archived: boolean;
  isTemplate: boolean;
  due: string | null;
  coverId: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface Checklist {
  id: string;
  cardId: string;
  title: string;
  position: number;
}
export interface CheckItem {
  id: string;
  checklistId: string;
  title: string;
  done: boolean;
  position: number;
}
export interface Label {
  id: string;
  boardId: string;
  title: string;
  color: string;
}
export interface CardLabel {
  cardId: string;
  labelId: string;
}
export interface Attachment {
  id: string;
  cardId: string;
  blobHash: string;
  name: string;
  size: number;
  mime: string;
  hasPreview: boolean;
  createdAt: string;
}
export interface Comment {
  id: string;
  cardId: string;
  text: string;
  createdAt: string;
}
export interface Activity {
  id: string;
  cardId: string;
  message: string;
  createdAt: string;
}
export interface Snapshot {
  boards: Board[];
  lists: BoardList[];
  cards: Card[];
  checklists: Checklist[];
  items: CheckItem[];
  labels: Label[];
  cardLabels: CardLabel[];
  attachments: Attachment[];
  comments: Comment[];
  activity: Activity[];
  settings: {
    showWelcome: boolean;
    lastBoardId: string | null;
    language: import("./i18n").Language;
  };
}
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
export const EMPTY_DOC = JSON.stringify({
  type: "doc",
  content: [{ type: "paragraph" }],
});
export const LABEL_COLORS = [
  "sage",
  "blue",
  "violet",
  "amber",
  "rose",
  "gray",
] as const;
