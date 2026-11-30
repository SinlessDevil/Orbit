// Card editor ViewModel: resolves the card's context and exposes its commands.
// Local drafts (title text, note text) stay in the View; committed changes go
// through `act` / `enqueue` from the Tasks controller.
import type { Snapshot } from "../../../shared/types";
import type { TasksController } from "./useTasksController";

export interface CardEditorDeps {
  data: Snapshot;
  act: TasksController["act"];
  enqueue: TasksController["enqueue"];
  notify: (message: string) => void;
  openCard: (id: string) => void;
  translate: (message: string) => string;
}

export function useCardEditor(id: string, deps: CardEditorDeps) {
  const { data, act, enqueue, notify, openCard, translate } = deps;
  // The dialog is mounted only while the card exists (see App).
  const card = data.cards.find((c) => c.id === id)!;
  const list = data.lists.find((l) => l.id === card.listId)!;
  const board = data.boards.find((b) => b.id === list.boardId)!;

  /** Saves a non-empty changed title; returns the title the draft should show. */
  const commitTitle = (draft: string) => {
    const value = draft.trim();
    if (value && value !== card.title)
      void act("card.update", { id, title: value });
    return value ? draft : card.title;
  };

  const addFiles = () => enqueue(() => window.workspace.addFiles(id));
  const dropFiles = (files: File[]) =>
    enqueue(() => window.workspace.dropFiles(id, files));
  const pasteImage = async () => {
    const result = await enqueue(() => window.workspace.pasteImage(id));
    if (!result) notify(translate("В буфере обмена нет изображения."));
  };
  const openAttachment = (attachmentId: string) =>
    void window.workspace
      .openAttachment(attachmentId)
      .catch((e) => notify(String(e)));

  const copy = async (asTemplate: boolean) => {
    const before = new Set(data.cards.map((c) => c.id));
    const result = await act("card.copy", {
      id,
      listId: card.listId,
      asTemplate,
    });
    if (!result) return;
    notify(
      asTemplate
        ? translate("Шаблон сохранён")
        : translate("Карточка скопирована"),
    );
    if (!asTemplate) {
      const fresh = result.cards.find((c) => !before.has(c.id));
      if (fresh) openCard(fresh.id);
    }
  };

  return {
    card,
    list,
    board,
    boardLists: data.lists.filter((l) => l.boardId === board.id && !l.archived),
    attachments: data.attachments.filter((a) => a.cardId === id),
    checklists: data.checklists.filter((c) => c.cardId === id),
    commitTitle,
    addFiles,
    dropFiles,
    pasteImage,
    openAttachment,
    copy,
    moveToList: (listId: string) =>
      act("card.move", { id, listId, index: Number.MAX_SAFE_INTEGER }),
    toggleDone: () => act("card.update", { id, done: !card.done }),
    setDue: (due: string | null) => act("card.update", { id, due }),
    toggleArchived: () => act("card.update", { id, archived: !card.archived }),
    createChecklist: (title: string) =>
      act("checklist.create", { cardId: id, title }),
  };
}

export type CardEditor = ReturnType<typeof useCardEditor>;
