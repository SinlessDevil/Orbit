// Task cards as targets of [[links]] from other sections (the shell gathers
// every section's targets; it does not know the Tasks model). Pure.
import type { WorkspaceLinkTarget } from "../../../platform/links/contracts";
import type { Snapshot } from "../model";

/** Every card except templates; archived when it, its list or board is. */
export function cardLinkTargets(snapshot: Snapshot): WorkspaceLinkTarget[] {
  const boards = new Map(snapshot.boards.map((b) => [b.id, b])),
    lists = new Map(snapshot.lists.map((l) => [l.id, l]));
  return snapshot.cards
    .filter((c) => !c.isTemplate)
    .map((c) => {
      const list = lists.get(c.listId),
        board = list && boards.get(list.boardId);
      return {
        kind: "card",
        id: c.id,
        title: c.title,
        context: (board?.title ?? "") + " / " + (list?.title ?? ""),
        done: c.done,
        archived: c.archived || !!list?.archived || !!board?.archived,
      };
    });
}

/** Where a linked card opens, or null when it is gone. */
export function cardLocation(snapshot: Snapshot, cardId: string) {
  const card = snapshot.cards.find((c) => c.id === cardId),
    list = card && snapshot.lists.find((l) => l.id === card.listId);
  return card && list ? { boardId: list.boardId, cardId: card.id } : null;
}
