// Tasks data model: the snapshot the renderer shows and its entities.
// Owned by the Tasks system; other systems never import it.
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
    /** Width of the app's left column (SIDEBAR_WIDTH range). */
    sidebarWidth: number;
    language: import("../../shared/i18n").Language;
  };
}
export const LABEL_COLORS = [
  "sage",
  "blue",
  "violet",
  "amber",
  "rose",
  "gray",
] as const;
