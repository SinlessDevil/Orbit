// Checklist and checklist item commands.
import { moveChecklistItem } from "../moveChecklistItem";
import { need, type TaskHandlers } from "./context";

export const checklistCommands: Pick<
  TaskHandlers,
  | "checklist.create"
  | "checklist.update"
  | "checklist.delete"
  | "item.create"
  | "item.update"
  | "item.move"
  | "item.delete"
> = {
  "checklist.create": (p, { repo, clock, event }) => {
    need(repo.findCard(p.cardId));
    repo.insertChecklist({
      id: clock.id(),
      cardId: p.cardId,
      title: p.title,
      position: repo.checklistsOf(p.cardId).length,
    });
    event(p.cardId, { type: "checklistAdded", title: p.title });
  },
  "checklist.update": (p, { repo }) => {
    need(repo.findChecklist(p.id));
    repo.renameChecklist(p.id, p.title);
  },
  "checklist.delete": (p, { repo, event }) => {
    const checklist = need(repo.findChecklist(p.id));
    repo.deleteChecklist(p.id);
    event(checklist.cardId, {
      type: "checklistRemoved",
      title: checklist.title,
    });
  },
  "item.create": (p, { repo, clock }) => {
    need(repo.findChecklist(p.checklistId));
    repo.insertItem({
      id: clock.id(),
      checklistId: p.checklistId,
      title: p.title,
      done: false,
      position: repo.itemsOf(p.checklistId).length,
    });
  },
  "item.update": ({ id, ...patch }, { repo }) => {
    need(repo.findItem(id));
    repo.updateItem(id, patch);
  },
  "item.move": (p, { repo }) => {
    moveChecklistItem(repo, p);
  },
  "item.delete": (p, { repo }) => {
    need(repo.findItem(p.id));
    repo.deleteItem(p.id);
  },
};
