// Links between sections. Sections never import each other: this shell part
// reads their public data (task cards, world stars, notes, designs), builds
// the link targets and opens a target in its own section. Notes get the
// cards, stars and designs (they resolve notes themselves); task descriptions
// and star texts get every target through WorkspaceLinksProvider.
import { useMemo, type ReactNode } from "react";
import type {
  LinkKind,
  WorkspaceLinkTarget,
  WorkspaceLinks,
} from "../../platform/links/contracts";
import { WorkspaceLinksProvider } from "../../platform/links/presentation/WorkspaceLinksContext";
import {
  NotesProvider,
  useNotesModel,
} from "../../features/notes/presentation/NotesProvider";
import { noteTitle } from "../../features/notes/presentation/noteSelectors";
import { useWorkspace } from "../../features/tasks/presentation/TasksContext";
import { useWorldsModel } from "../../features/worlds/presentation/WorldsProvider";
import { useDesignModel } from "../../features/design/presentation/DesignProvider";
import { useTranslator } from "../../platform/localization/presentation/LanguageProvider";

export interface SectionNavigation {
  /** Shows the Tasks board of a card and opens the card. */
  toCard(boardId: string, cardId: string): void;
  /** Switches to a section (closing an open task card). */
  toSection(section: "notes" | "worlds" | "design"): void;
}

/** Cards, stars and designs as link targets, and how to open them. */
function useOtherTargets(navigation: SectionNavigation) {
  const tasks = useWorkspace().data,
    worlds = useWorldsModel(),
    design = useDesignModel(),
    t = useTranslator();
  const targets = useMemo((): WorkspaceLinkTarget[] => {
    const boards = new Map(tasks.boards.map((b) => [b.id, b])),
      lists = new Map(tasks.lists.map((l) => [l.id, l])),
      spaces = new Map(worlds.data.spaces.map((s) => [s.id, s]));
    const cards = tasks.cards
      .filter((c) => !c.isTemplate)
      .map((c): WorkspaceLinkTarget => {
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
    const stars = worlds.data.nodes.map((n): WorkspaceLinkTarget => {
      const space = spaces.get(n.spaceId);
      return {
        kind: "star",
        id: n.id,
        title: n.title,
        context: space?.title ?? "",
        archived: !!space?.archived,
      };
    });
    // A trashed design is gone for links until it is restored.
    const designs = design.data.documents
      .filter((d) => !d.trashedAt)
      .map((d): WorkspaceLinkTarget => ({
        kind: "design",
        id: d.id,
        title: d.title,
        context: t("Макет"),
        archived: !!d.archivedAt,
      }));
    return [...cards, ...stars, ...designs];
  }, [tasks, worlds.data, design.data, t]);
  const open = (kind: Exclude<LinkKind, "note">, id: string) => {
    if (kind === "card") {
      const card = tasks.cards.find((c) => c.id === id),
        list = card && tasks.lists.find((l) => l.id === card.listId);
      if (card && list) navigation.toCard(list.boardId, card.id);
      return;
    }
    if (kind === "design") {
      if (!design.data.documents.some((d) => d.id === id && !d.trashedAt))
        return;
      navigation.toSection("design");
      design.actions.open(id);
      return;
    }
    const node = worlds.data.nodes.find((n) => n.id === id),
      space = node && worlds.data.spaces.find((s) => s.id === node.spaceId);
    if (!node || !space) return;
    navigation.toSection("worlds");
    void worlds.actions.changeSpace(space.id).then(() => {
      worlds.actions.enter(space.rootId);
      worlds.actions.select(node.id);
    });
  };
  return { targets, open };
}

/** Adds notes to the targets for editors outside Notes. */
function AllTargets({
  others,
  navigation,
  children,
}: {
  others: ReturnType<typeof useOtherTargets>;
  navigation: SectionNavigation;
  children: ReactNode;
}) {
  const notes = useNotesModel(),
    t = useTranslator();
  const targets = useMemo(
    () => [
      ...notes.data.notes
        .filter((n) => !n.isTemplate && !n.trashedAt)
        .map((n): WorkspaceLinkTarget => ({
          kind: "note",
          id: n.id,
          title: noteTitle(n) || t("Без названия"),
          context: t("Заметка"),
          archived: !!n.archivedAt,
        })),
      ...others.targets,
    ],
    [notes.data.notes, others.targets, t],
  );
  const links: WorkspaceLinks = {
    targets: () => targets,
    open: (kind, id) => {
      if (kind !== "note") return others.open(kind, id);
      if (!notes.data.notes.some((n) => n.id === id && !n.trashedAt)) return;
      navigation.toSection("notes");
      notes.actions.open(id);
    },
  };
  return (
    <WorkspaceLinksProvider value={links}>{children}</WorkspaceLinksProvider>
  );
}

export function LinkedSections({
  notesActive,
  navigation,
  children,
}: {
  notesActive: boolean;
  navigation: SectionNavigation;
  children: ReactNode;
}) {
  const others = useOtherTargets(navigation);
  const forNotes: WorkspaceLinks = {
    targets: () => others.targets,
    open: (kind, id) => {
      if (kind !== "note") others.open(kind, id);
    },
  };
  return (
    <NotesProvider active={notesActive} links={forNotes}>
      <AllTargets others={others} navigation={navigation}>
        {children}
      </AllTargets>
    </NotesProvider>
  );
}
