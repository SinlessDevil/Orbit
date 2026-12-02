import { copyTaskCard } from "./copyTaskCard";
import { moveChecklistItem } from "./moveChecklistItem";
// Tasks use cases: validates each command against the public contract, applies
// the rules, and persists through the TasksRepository port. No SQL here.
import type { Attachment, Card, Snapshot } from "../../../shared/types";
import { EMPTY_DOC } from "../../../shared/types";
import { translate } from "../../../shared/i18n";
import type { ImportedFile } from "../../../platform/files/contracts";
import {
  cardIdSchema,
  isTasksCommandName,
  parseTasksCommand,
  type TasksCommandName,
} from "../contracts";
import { placeAt } from "../domain/ordering";
import { decodeCardEvent, type CardEvent } from "../domain/events";
import type { TasksClock, TasksRepository } from "./ports";

const NOT_FOUND = "Объект не найден. Возможно, он уже удалён.";
const STARTER_LISTS = ["Нужно сделать", "В процессе", "Готово"];
const RENAME_EVENT_WINDOW_MS = 60_000;

function need<T>(value: T | undefined): T {
  if (value === undefined) throw new Error(NOT_FOUND);
  return value;
}

export class TasksService {
  constructor(
    private readonly repo: TasksRepository,
    private readonly clock: TasksClock,
  ) {}

  snapshot(): Snapshot {
    return this.repo.snapshot();
  }

  language() {
    return this.repo.language();
  }

  /** Validates and applies one command atomically; returns the new snapshot. */
  apply(operation: string, input: unknown): Snapshot {
    if (!isTasksCommandName(operation)) throw new Error("Неизвестная операция");
    this.repo.transaction(() => this.execute(operation, input));
    return this.repo.snapshot();
  }

  requireCard(cardId: unknown): Card {
    return need(this.repo.findCard(cardIdSchema.parse(cardId)));
  }

  requireAttachment(attachmentId: unknown): Attachment {
    return need(this.repo.findAttachment(cardIdSchema.parse(attachmentId)));
  }

  /** Links an ingested file to a card; the first image becomes the cover. */
  addAttachment(cardId: string, file: ImportedFile) {
    const card = this.requireCard(cardId);
    if (this.repo.hasAttachmentBlob(card.id, file.hash)) return;
    this.repo.transaction(() => {
      const id = this.clock.id();
      this.repo.insertAttachment(
        { id, cardId: card.id, name: file.name, createdAt: this.clock.now() },
        file,
      );
      const current = need(this.repo.findCard(card.id));
      if (!current.coverId && file.mime.startsWith("image/"))
        this.repo.updateCard(card.id, { coverId: id });
      this.event(card.id, { type: "attachmentAdded", name: file.name });
    });
  }

  private event(cardId: string, event: CardEvent) {
    this.repo.appendEvent(this.clock.id(), cardId, event, this.clock.now());
  }

  private execute(op: TasksCommandName, input: unknown) {
    const repo = this.repo;
    switch (op) {
      case "board.create": {
        const p = parseTasksCommand(op, input);
        const board = this.clock.id();
        repo.insertBoard({
          id: board,
          title: p.title,
          favorite: false,
          archived: false,
          createdAt: this.clock.now(),
        });
        const language = repo.language();
        STARTER_LISTS.forEach((name, position) =>
          repo.insertList({
            id: this.clock.id(),
            boardId: board,
            title: translate(language, name),
            position,
            archived: false,
          }),
        );
        repo.updateSettings({ lastBoardId: board });
        return;
      }
      case "board.update": {
        const { id, ...patch } = parseTasksCommand(op, input);
        need(repo.findBoard(id));
        repo.updateBoard(id, patch);
        return;
      }
      case "list.create": {
        const p = parseTasksCommand(op, input);
        need(repo.findBoard(p.boardId));
        repo.insertList({
          id: this.clock.id(),
          boardId: p.boardId,
          title: p.title,
          position: repo.countLists(p.boardId),
          archived: false,
        });
        return;
      }
      case "list.update": {
        const { id, ...patch } = parseTasksCommand(op, input);
        need(repo.findList(id));
        repo.updateList(id, patch);
        return;
      }
      case "list.move": {
        const p = parseTasksCommand(op, input);
        const list = need(repo.findList(p.id));
        repo.setListOrder(
          placeAt(repo.activeListIds(list.boardId, p.id), p.id, p.index),
        );
        return;
      }
      case "card.create": {
        const p = parseTasksCommand(op, input);
        need(repo.findList(p.listId));
        const id = this.clock.id(),
          at = this.clock.now();
        repo.insertCard({
          id,
          listId: p.listId,
          title: p.title,
          description: EMPTY_DOC,
          position: repo.countCards(p.listId),
          done: false,
          archived: false,
          isTemplate: false,
          due: null,
          coverId: null,
          createdAt: at,
          updatedAt: at,
        });
        this.event(id, { type: "created" });
        return;
      }
      case "card.update": {
        const { id, ...patch } = parseTasksCommand(op, input);
        const before = need(repo.findCard(id));
        repo.updateCard(id, { ...patch, updatedAt: this.clock.now() });
        if (patch.done !== undefined && patch.done !== before.done)
          this.event(id, { type: patch.done ? "completed" : "reopened" });
        if (patch.archived !== undefined && patch.archived !== before.archived)
          this.event(id, { type: patch.archived ? "archived" : "restored" });
        if (patch.title && patch.title !== before.title) {
          const recent = repo.lastActivity(id);
          const recentRename =
            recent &&
            (recent.message === "Название изменено" ||
              decodeCardEvent(recent.message)?.type === "renamed") &&
            Date.parse(this.clock.now()) - Date.parse(recent.createdAt) <=
              RENAME_EVENT_WINDOW_MS;
          if (!recentRename) this.event(id, { type: "renamed" });
        }
        if (patch.due !== undefined && patch.due !== before.due)
          this.event(
            id,
            patch.due
              ? { type: "dueSet", due: patch.due }
              : { type: "dueCleared" },
          );
        return;
      }
      case "card.move": {
        const p = parseTasksCommand(op, input);
        const card = need(repo.findCard(p.id)),
          target = need(repo.findList(p.listId)),
          source = need(repo.findList(card.listId));
        if (target.archived && target.id !== source.id)
          throw new Error("Нельзя переместить карточку в архивную колонку.");
        const order = placeAt(
          repo.activeCardIds(p.listId, p.id),
          p.id,
          p.index,
        );
        repo.updateCard(p.id, {
          listId: target.id,
          updatedAt: this.clock.now(),
        });
        repo.setCardOrder(order);
        if (source.boardId !== target.boardId) repo.clearCardLabels(p.id);
        if (source.id !== target.id)
          this.event(p.id, { type: "moved", list: target.title });
        return;
      }
      case "card.copy": {
        const p = parseTasksCommand(op, input);
        copyTaskCard(repo, this.clock, p);
        return;
      }
      case "card.delete": {
        const p = parseTasksCommand(op, input);
        const card = need(repo.findCard(p.id));
        repo.deleteCard(p.id);
        if (!card.archived && !card.isTemplate)
          repo.setCardOrder(repo.activeCardIds(card.listId, p.id));
        return;
      }
      case "checklist.create": {
        const p = parseTasksCommand(op, input);
        need(repo.findCard(p.cardId));
        repo.insertChecklist({
          id: this.clock.id(),
          cardId: p.cardId,
          title: p.title,
          position: repo.checklistsOf(p.cardId).length,
        });
        this.event(p.cardId, { type: "checklistAdded", title: p.title });
        return;
      }
      case "checklist.update": {
        const p = parseTasksCommand(op, input);
        need(repo.findChecklist(p.id));
        repo.renameChecklist(p.id, p.title);
        return;
      }
      case "checklist.delete": {
        const p = parseTasksCommand(op, input);
        const checklist = need(repo.findChecklist(p.id));
        repo.deleteChecklist(p.id);
        this.event(checklist.cardId, {
          type: "checklistRemoved",
          title: checklist.title,
        });
        return;
      }
      case "item.create": {
        const p = parseTasksCommand(op, input);
        need(repo.findChecklist(p.checklistId));
        repo.insertItem({
          id: this.clock.id(),
          checklistId: p.checklistId,
          title: p.title,
          done: false,
          position: repo.itemsOf(p.checklistId).length,
        });
        return;
      }
      case "item.update": {
        const { id, ...patch } = parseTasksCommand(op, input);
        need(repo.findItem(id));
        repo.updateItem(id, patch);
        return;
      }
      case "item.move": {
        const p = parseTasksCommand(op, input);
        moveChecklistItem(repo, p);
        return;
      }
      case "item.delete": {
        const p = parseTasksCommand(op, input);
        need(repo.findItem(p.id));
        repo.deleteItem(p.id);
        return;
      }
      case "label.create": {
        const p = parseTasksCommand(op, input);
        need(repo.findBoard(p.boardId));
        repo.insertLabel({
          id: this.clock.id(),
          boardId: p.boardId,
          title: p.title,
          color: p.color,
        });
        return;
      }
      case "label.delete": {
        const p = parseTasksCommand(op, input);
        need(repo.findLabel(p.id));
        repo.deleteLabel(p.id);
        return;
      }
      case "card.label": {
        const p = parseTasksCommand(op, input);
        const card = need(repo.findCard(p.cardId)),
          label = need(repo.findLabel(p.labelId)),
          list = need(repo.findList(card.listId));
        if (label.boardId !== list.boardId)
          throw new Error("Метка принадлежит другой доске.");
        repo.setCardLabel(p.cardId, p.labelId, p.enabled);
        return;
      }
      case "comment.add": {
        const p = parseTasksCommand(op, input);
        need(repo.findCard(p.cardId));
        repo.insertComment({
          id: this.clock.id(),
          cardId: p.cardId,
          text: p.text,
          createdAt: this.clock.now(),
        });
        return;
      }
      case "comment.delete": {
        const p = parseTasksCommand(op, input);
        need(repo.findComment(p.id));
        repo.deleteComment(p.id);
        return;
      }
      case "attachment.remove": {
        const p = parseTasksCommand(op, input);
        const attachment = need(repo.findAttachment(p.id));
        const card = need(repo.findCard(attachment.cardId));
        if (card.coverId === p.id) repo.updateCard(card.id, { coverId: null });
        repo.deleteAttachment(p.id);
        this.event(attachment.cardId, {
          type: "attachmentRemoved",
          name: attachment.name,
        });
        return;
      }
      case "attachment.cover": {
        const p = parseTasksCommand(op, input);
        need(repo.findCard(p.cardId));
        if (p.attachmentId) {
          const attachment = need(repo.findAttachment(p.attachmentId));
          if (
            attachment.cardId !== p.cardId ||
            !attachment.mime.startsWith("image/")
          )
            throw new Error("Это изображение не принадлежит карточке.");
        }
        repo.updateCard(p.cardId, { coverId: p.attachmentId });
        return;
      }
      case "settings.update": {
        const p = parseTasksCommand(op, input);
        if (p.lastBoardId) need(repo.findBoard(p.lastBoardId));
        repo.updateSettings(p);
        return;
      }
    }
  }
}
