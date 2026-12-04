// Agent use cases of Tasks: whole plans (a board with lists and cards, cards
// for a list) applied through the ordinary Tasks commands inside one
// transaction, so a plan lands whole or not at all. Labels are named; a
// missing one is made on the board. Texts arrive as Markdown.
import type { TasksService } from "./TasksService";
import type { TasksCommandName } from "../contracts";
import { LABEL_COLORS, type Snapshot } from "../model";
import { markdownToDocument } from "../../../platform/text/markdownToDocument";
import { explicitLink } from "../../../platform/links/markdownLinks";

export type LabelColor = (typeof LABEL_COLORS)[number];
export interface ChecklistPlan {
  title: string;
  items: (string | { title: string; done?: boolean })[];
}
export interface CardPlan {
  title: string;
  description?: string;
  done?: boolean;
  due?: string | null;
  labels?: string[];
  checklists?: ChecklistPlan[];
}
export interface ListPlan {
  title: string;
  cards?: CardPlan[];
}
export interface LabelPlan {
  title: string;
  color?: LabelColor;
}
export interface BoardPlan {
  title: string;
  lists?: ListPlan[];
  labels?: LabelPlan[];
}

type Run = (operation: TasksCommandName, input: unknown) => string[];

/** Finds or makes the board's labels by name (case-insensitive). */
function labelIds(
  run: Run,
  read: () => Snapshot,
  boardId: string,
  names: readonly string[],
  colors: ReadonlyMap<string, LabelColor> = new Map(),
) {
  const ids = new Map<string, string>();
  for (const name of names) {
    const key = name.trim().toLocaleLowerCase();
    if (!key || ids.has(key)) continue;
    const board = read().labels.filter((l) => l.boardId === boardId);
    const existing = board.find((l) => l.title.toLocaleLowerCase() === key);
    if (existing) ids.set(key, existing.id);
    else {
      const color =
        colors.get(key) ?? LABEL_COLORS[board.length % LABEL_COLORS.length];
      ids.set(
        key,
        run("label.create", { boardId, title: name.trim(), color })[0],
      );
    }
  }
  return ids;
}

function addCard(
  run: Run,
  read: () => Snapshot,
  boardId: string,
  listId: string,
  plan: CardPlan,
  colors?: ReadonlyMap<string, LabelColor>,
) {
  const id = run("card.create", { listId, title: plan.title })[0];
  const patch: Record<string, unknown> = {};
  if (plan.description?.trim())
    patch.description = markdownToDocument(plan.description, {
      link: explicitLink,
    });
  if (plan.done) patch.done = true;
  if (plan.due) patch.due = plan.due;
  if (Object.keys(patch).length) run("card.update", { id, ...patch });
  const labels = labelIds(run, read, boardId, plan.labels ?? [], colors);
  for (const labelId of labels.values())
    run("card.label", { cardId: id, labelId, enabled: true });
  for (const checklist of plan.checklists ?? []) {
    const checklistId = run("checklist.create", {
      cardId: id,
      title: checklist.title,
    })[0];
    for (const item of checklist.items) {
      const { title, done } =
        typeof item === "string" ? { title: item, done: false } : item;
      const itemId = run("item.create", { checklistId, title })[0];
      if (done) run("item.update", { id: itemId, done: true });
    }
  }
  return id;
}

/**
 * A new board from a plan. Its starter lists take the plan's first list
 * titles; lists beyond them are added, starters the plan does not use are
 * archived. Without lists the starters stay.
 */
export function createBoardFromPlan(tasks: TasksService, plan: BoardPlan) {
  return tasks.batch((run, read) => {
    const [boardId, ...starters] = run("board.create", { title: plan.title });
    const lists = plan.lists ?? [];
    const colors = new Map(
      (plan.labels ?? [])
        .filter((l) => l.color)
        .map((l) => [l.title.trim().toLocaleLowerCase(), l.color!]),
    );
    labelIds(
      run,
      read,
      boardId,
      (plan.labels ?? []).map((l) => l.title),
      colors,
    );
    const starterLists = read()
      .lists.filter((l) => l.boardId === boardId && starters.includes(l.id))
      .sort((a, b) => a.position - b.position);
    const result: {
      boardId: string;
      lists: { id: string; title: string; cards: string[] }[];
    } = { boardId, lists: [] };
    lists.forEach((list, index) => {
      const starter = starterLists[index];
      let listId: string;
      if (starter) {
        listId = starter.id;
        if (starter.title !== list.title)
          run("list.update", { id: listId, title: list.title });
      } else listId = run("list.create", { boardId, title: list.title })[0];
      result.lists.push({
        id: listId,
        title: list.title,
        cards: (list.cards ?? []).map((card) =>
          addCard(run, read, boardId, listId, card, colors),
        ),
      });
    });
    if (lists.length)
      for (const unused of starterLists.slice(lists.length))
        run("list.update", { id: unused.id, archived: true });
    return result;
  });
}

/** A new list on a board, with its cards, at the end. */
export function createListFromPlan(
  tasks: TasksService,
  boardId: string,
  plan: ListPlan,
) {
  return tasks.batch((run, read) => {
    const listId = run("list.create", { boardId, title: plan.title })[0];
    return {
      listId,
      cards: (plan.cards ?? []).map((card) =>
        addCard(run, read, boardId, listId, card),
      ),
    };
  });
}

/** Cards added to the end of a list, in order. */
export function addCardsFromPlan(
  tasks: TasksService,
  listId: string,
  cards: readonly CardPlan[],
) {
  return tasks.batch((run, read) => {
    const list = read().lists.find((l) => l.id === listId);
    if (!list) throw new Error("Колонка не найдена.");
    return cards.map((card) => addCard(run, read, list.boardId, listId, card));
  });
}

export interface CardChange {
  title?: string;
  description?: string;
  done?: boolean;
  due?: string | null;
  addLabels?: string[];
  removeLabels?: string[];
}

/** Edits one card; labels are added or removed by name. */
export function changeCard(
  tasks: TasksService,
  cardId: string,
  change: CardChange,
) {
  return tasks.batch((run, read) => {
    const s = read();
    const card = s.cards.find((c) => c.id === cardId);
    if (!card) throw new Error("Карточка не найдена.");
    const boardId = s.lists.find((l) => l.id === card.listId)!.boardId;
    const patch: Record<string, unknown> = {};
    if (change.title !== undefined) patch.title = change.title;
    if (change.description !== undefined)
      patch.description = markdownToDocument(change.description, {
        link: explicitLink,
      });
    if (change.done !== undefined) patch.done = change.done;
    if (change.due !== undefined) patch.due = change.due;
    if (Object.keys(patch).length) run("card.update", { id: cardId, ...patch });
    const add = labelIds(run, read, boardId, change.addLabels ?? []);
    for (const labelId of add.values())
      run("card.label", { cardId, labelId, enabled: true });
    const remove = new Set(
      (change.removeLabels ?? []).map((n) => n.trim().toLocaleLowerCase()),
    );
    for (const label of read().labels)
      if (
        label.boardId === boardId &&
        remove.has(label.title.toLocaleLowerCase())
      )
        run("card.label", { cardId, labelId: label.id, enabled: false });
  });
}
