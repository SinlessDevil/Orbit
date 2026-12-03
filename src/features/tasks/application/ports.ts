// Persistence port for Tasks. The application layer (TasksService) depends on
// this interface only; SqliteTasksRepository implements it.
import type {
  Attachment,
  Board,
  BoardList,
  Card,
  CheckItem,
  Checklist,
  Comment,
  Label,
  Snapshot,
} from "../model";
import type { Language } from "../../../shared/i18n";
import type { CardEvent } from "../domain/events";
import type { ImportedFile } from "../../../platform/files/contracts";

export type BoardPatch = Partial<
  Pick<Board, "title" | "favorite" | "archived">
>;
export type ListPatch = Partial<Pick<BoardList, "title" | "archived">>;
export type CardPatch = Partial<
  Pick<
    Card,
    | "listId"
    | "title"
    | "description"
    | "done"
    | "archived"
    | "due"
    | "isTemplate"
    | "coverId"
    | "updatedAt"
  >
>;
export type SettingsPatch = Partial<Snapshot["settings"]>;

export interface TasksRepository {
  /** Runs `operation` atomically; any thrown error rolls everything back. */
  transaction<T>(operation: () => T): T;
  snapshot(): Snapshot;
  language(): Language;
  updateSettings(patch: SettingsPatch): void;
  /** Archived boards, lists and cards for good, with what they own. */
  deleteArchived(): void;
  /** Every board with everything on it; settings stay. */
  deleteAllBoards(): void;

  findBoard(id: string): Board | undefined;
  insertBoard(board: Board): void;
  updateBoard(id: string, patch: BoardPatch): void;

  findList(id: string): BoardList | undefined;
  insertList(list: BoardList): void;
  updateList(id: string, patch: ListPatch): void;
  /** All lists of a board, archived included (for the next position). */
  countLists(boardId: string): number;
  /** Ids of active lists in order, excluding `exceptId`. */
  activeListIds(boardId: string, exceptId: string): string[];
  setListOrder(ids: readonly string[]): void;

  findCard(id: string): Card | undefined;
  insertCard(card: Card): void;
  updateCard(id: string, patch: CardPatch): void;
  deleteCard(id: string): void;
  countCards(listId: string): number;
  /** Ids of active, non-template cards of a list in order, excluding `exceptId`. */
  activeCardIds(listId: string, exceptId: string): string[];
  setCardOrder(ids: readonly string[]): void;

  findChecklist(id: string): Checklist | undefined;
  checklistsOf(cardId: string): Checklist[];
  insertChecklist(checklist: Checklist): void;
  renameChecklist(id: string, title: string): void;
  deleteChecklist(id: string): void;

  findItem(id: string): CheckItem | undefined;
  itemsOf(checklistId: string): CheckItem[];
  insertItem(item: CheckItem): void;
  updateItem(
    id: string,
    patch: Partial<Pick<CheckItem, "title" | "done" | "checklistId">>,
  ): void;
  deleteItem(id: string): void;
  setItemOrder(ids: readonly string[]): void;

  findLabel(id: string): Label | undefined;
  insertLabel(label: Label): void;
  deleteLabel(id: string): void;
  labelIdsOf(cardId: string): string[];
  setCardLabel(cardId: string, labelId: string, enabled: boolean): void;
  clearCardLabels(cardId: string): void;

  findComment(id: string): Comment | undefined;
  insertComment(comment: Comment): void;
  deleteComment(id: string): void;

  findAttachment(id: string): Attachment | undefined;
  attachmentsOf(cardId: string): Attachment[];
  hasAttachmentBlob(cardId: string, hash: string): boolean;
  /** Registers the shared blob if new and links it to the card. */
  insertAttachment(
    attachment: { id: string; cardId: string; name: string; createdAt: string },
    file: ImportedFile,
  ): void;
  deleteAttachment(id: string): void;

  appendEvent(id: string, cardId: string, event: CardEvent, at: string): void;
  /** Most recent activity record of a card (raw stored message). */
  lastActivity(
    cardId: string,
  ): { message: string; createdAt: string } | undefined;
}

export interface TasksClock {
  id(): string;
  now(): string;
}
