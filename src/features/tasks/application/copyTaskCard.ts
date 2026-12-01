import type { TasksRepository, TasksClock } from "./ports";
import type { TasksCommand } from "../contracts";

function need<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("Объект не найден. Возможно, он уже удалён.");
  return value;
}

/** Invoked inside the service transaction; source content and references are preserved. */
export function copyTaskCard(repo: TasksRepository, clock: TasksClock, input: TasksCommand<"card.copy">) {
    const { id: sourceId, listId, asTemplate, title } = input;
    const source = need(repo.findCard(sourceId)),
      target = need(repo.findList(listId)),
      origin = need(repo.findList(source.listId));
    const id = clock.id(),
      at = clock.now();
    repo.insertCard({
      id,
      listId,
      title: title || source.title,
      description: source.description,
      position: repo.countCards(listId),
      done: false,
      archived: false,
      isTemplate: asTemplate,
      due: null,
      coverId: null,
      createdAt: at,
      updatedAt: at,
    });
    for (const checklist of repo.checklistsOf(sourceId)) {
      const copyId = clock.id();
      repo.insertChecklist({ ...checklist, id: copyId, cardId: id });
      for (const item of repo.itemsOf(checklist.id))
        repo.insertItem({
          ...item,
          id: clock.id(),
          checklistId: copyId,
          done: false,
        });
    }
    const attachmentIds = new Map<string, string>();
    for (const a of repo.attachmentsOf(sourceId)) {
      const copyId = clock.id();
      attachmentIds.set(a.id, copyId);
      repo.insertAttachment(
        { id: copyId, cardId: id, name: a.name, createdAt: at },
        {
          hash: a.blobHash,
          name: a.name,
          size: a.size,
          mime: a.mime,
          hasPreview: a.hasPreview,
        },
      );
    }
    if (source.coverId && attachmentIds.has(source.coverId))
      repo.updateCard(id, { coverId: attachmentIds.get(source.coverId)! });
    if (target.boardId === origin.boardId)
      for (const labelId of repo.labelIdsOf(sourceId))
        repo.setCardLabel(id, labelId, true);
    repo.appendEvent(clock.id(), id, asTemplate ? { type: "templateCreated" } : { type: "copiedFrom", card: source.title }, clock.now());
}
