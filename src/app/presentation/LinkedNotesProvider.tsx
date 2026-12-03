// Composition of Notes with the other sections. Notes may link to task cards
// and world stars but never import Tasks or Worlds: this shell component
// reads both sections' public snapshots, builds the Notes link port (titles,
// done/archived state, how to open a target) and passes it in.
import { useMemo, type ReactNode } from "react";
import type {
  ExternalLinkTarget,
  NotesLinkPort,
} from "../../features/notes/contracts";
import { NotesProvider } from "../../features/notes/presentation/NotesProvider";
import { useWorkspace } from "../../features/tasks/presentation/TasksContext";
import { useWorldsModel } from "../../features/worlds/presentation/WorldsProvider";

export interface SectionNavigation {
  /** Shows the Tasks board of a card and opens the card. */
  toCard(boardId: string, cardId: string): void;
  /** Switches to the Worlds section. */
  toWorlds(): void;
}

export function LinkedNotesProvider({
  active,
  navigation,
  children,
}: {
  active: boolean;
  navigation: SectionNavigation;
  children: ReactNode;
}) {
  const tasks = useWorkspace().data,
    worlds = useWorldsModel();
  const targets = useMemo((): ExternalLinkTarget[] => {
    const boards = new Map(tasks.boards.map((b) => [b.id, b])),
      lists = new Map(tasks.lists.map((l) => [l.id, l])),
      spaces = new Map(worlds.data.spaces.map((s) => [s.id, s]));
    const cards = tasks.cards
      .filter((c) => !c.isTemplate)
      .map((c): ExternalLinkTarget => {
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
    const stars = worlds.data.nodes.map((n): ExternalLinkTarget => {
      const space = spaces.get(n.spaceId);
      return {
        kind: "star",
        id: n.id,
        title: n.title,
        context: space?.title ?? "",
        archived: !!space?.archived,
      };
    });
    return [...cards, ...stars];
  }, [tasks, worlds.data]);
  const links: NotesLinkPort = {
    targets: () => targets,
    open: (kind, id) => {
      if (kind === "card") {
        const card = tasks.cards.find((c) => c.id === id),
          list = card && tasks.lists.find((l) => l.id === card.listId);
        if (card && list) navigation.toCard(list.boardId, card.id);
        return;
      }
      const node = worlds.data.nodes.find((n) => n.id === id),
        space = node && worlds.data.spaces.find((s) => s.id === node.spaceId);
      if (!node || !space) return;
      navigation.toWorlds();
      void worlds.actions.changeSpace(space.id).then(() => {
        worlds.actions.enter(space.rootId);
        worlds.actions.select(node.id);
      });
    },
  };
  return (
    <NotesProvider active={active} links={links}>
      {children}
    </NotesProvider>
  );
}
