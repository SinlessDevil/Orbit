import type { TasksRepository } from "./ports";
import { placeAt } from "../domain/ordering";

/** The service transaction makes transfer and both order updates atomic. */
export function moveChecklistItem(
  repo: TasksRepository,
  input: { id: string; index: number; checklistId?: string },
) {
  const item = repo.findItem(input.id);
  if (!item) throw new Error("Объект не найден. Возможно, он уже удалён.");
  const source = repo.findChecklist(item.checklistId);
  const target = repo.findChecklist(input.checklistId || item.checklistId);
  if (!source || !target)
    throw new Error("Объект не найден. Возможно, он уже удалён.");
  if (source.cardId !== target.cardId)
    throw new Error("Пункты можно переносить только внутри одной карточки.");
  const order = repo
    .itemsOf(target.id)
    .map((i) => i.id)
    .filter((id) => id !== item.id);
  if (source.id !== target.id) {
    repo.updateItem(item.id, { checklistId: target.id });
    repo.setItemOrder(repo.itemsOf(source.id).map((i) => i.id));
  }
  repo.setItemOrder(placeAt(order, item.id, input.index));
}
