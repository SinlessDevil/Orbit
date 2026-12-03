// Card, card label, comment and attachment commands.
import { EMPTY_RICH_DOCUMENT as EMPTY_DOC } from "../../../../platform/text/document";
import { placeAt } from "../../domain/ordering";
import { decodeCardEvent } from "../../domain/events";
import { copyTaskCard } from "../copyTaskCard";
import { need, type TaskHandlers } from "./context";

/** Renames within this window are recorded as one history event. */
const RENAME_EVENT_WINDOW_MS = 60_000;

export const cardCommands: Pick<
  TaskHandlers,
  | "card.create"
  | "card.update"
  | "card.move"
  | "card.copy"
  | "card.delete"
  | "card.label"
  | "comment.add"
  | "comment.delete"
  | "attachment.remove"
  | "attachment.cover"
> = {
  "card.create": (p, { repo, clock, event }) => {
    need(repo.findList(p.listId));
    const id = clock.id(),
      at = clock.now();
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
    event(id, { type: "created" });
  },
  "card.update": ({ id, ...patch }, { repo, clock, event }) => {
    const before = need(repo.findCard(id));
    repo.updateCard(id, { ...patch, updatedAt: clock.now() });
    if (patch.done !== undefined && patch.done !== before.done)
      event(id, { type: patch.done ? "completed" : "reopened" });
    if (patch.archived !== undefined && patch.archived !== before.archived)
      event(id, { type: patch.archived ? "archived" : "restored" });
    if (patch.title && patch.title !== before.title) {
      const recent = repo.lastActivity(id);
      const recentRename =
        recent &&
        (recent.message === "Название изменено" ||
          decodeCardEvent(recent.message)?.type === "renamed") &&
        Date.parse(clock.now()) - Date.parse(recent.createdAt) <=
          RENAME_EVENT_WINDOW_MS;
      if (!recentRename) event(id, { type: "renamed" });
    }
    if (patch.due !== undefined && patch.due !== before.due)
      event(
        id,
        patch.due ? { type: "dueSet", due: patch.due } : { type: "dueCleared" },
      );
  },
  "card.move": (p, { repo, clock, event }) => {
    const card = need(repo.findCard(p.id)),
      target = need(repo.findList(p.listId)),
      source = need(repo.findList(card.listId));
    if (target.archived && target.id !== source.id)
      throw new Error("Нельзя переместить карточку в архивную колонку.");
    const order = placeAt(repo.activeCardIds(p.listId, p.id), p.id, p.index);
    repo.updateCard(p.id, {
      listId: target.id,
      updatedAt: clock.now(),
    });
    repo.setCardOrder(order);
    if (source.boardId !== target.boardId) repo.clearCardLabels(p.id);
    if (source.id !== target.id)
      event(p.id, { type: "moved", list: target.title });
  },
  "card.copy": (p, { repo, clock }) => {
    copyTaskCard(repo, clock, p);
  },
  "card.delete": (p, { repo }) => {
    const card = need(repo.findCard(p.id));
    repo.deleteCard(p.id);
    if (!card.archived && !card.isTemplate)
      repo.setCardOrder(repo.activeCardIds(card.listId, p.id));
  },
  "card.label": (p, { repo }) => {
    const card = need(repo.findCard(p.cardId)),
      label = need(repo.findLabel(p.labelId)),
      list = need(repo.findList(card.listId));
    if (label.boardId !== list.boardId)
      throw new Error("Метка принадлежит другой доске.");
    repo.setCardLabel(p.cardId, p.labelId, p.enabled);
  },
  "comment.add": (p, { repo, clock }) => {
    need(repo.findCard(p.cardId));
    repo.insertComment({
      id: clock.id(),
      cardId: p.cardId,
      text: p.text,
      createdAt: clock.now(),
    });
  },
  "comment.delete": (p, { repo }) => {
    need(repo.findComment(p.id));
    repo.deleteComment(p.id);
  },
  "attachment.remove": (p, { repo, event }) => {
    const attachment = need(repo.findAttachment(p.id));
    const card = need(repo.findCard(attachment.cardId));
    if (card.coverId === p.id) repo.updateCard(card.id, { coverId: null });
    repo.deleteAttachment(p.id);
    event(attachment.cardId, {
      type: "attachmentRemoved",
      name: attachment.name,
    });
  },
  "attachment.cover": (p, { repo }) => {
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
  },
};
