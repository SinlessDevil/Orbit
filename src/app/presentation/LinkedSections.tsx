// Links between sections. Sections never import each other: this shell part
// takes each section's link targets (its presentation/linkTargets.ts decides
// what can be linked) and opens a target in its own section. Notes get the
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
import {
  isLinkableNote,
  noteLinkTargets,
} from "../../features/notes/presentation/linkTargets";
import { useWorkspace } from "../../features/tasks/presentation/TasksContext";
import {
  cardLinkTargets,
  cardLocation,
} from "../../features/tasks/presentation/linkTargets";
import { useWorldsModel } from "../../features/worlds/presentation/WorldsProvider";
import {
  starLinkTargets,
  starLocation,
} from "../../features/worlds/presentation/linkTargets";
import { useDesignModel } from "../../features/design/presentation/DesignProvider";
import {
  designLinkTargets,
  isLinkableDesign,
} from "../../features/design/presentation/linkTargets";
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
  const targets = useMemo(
    (): WorkspaceLinkTarget[] => [
      ...cardLinkTargets(tasks),
      ...starLinkTargets(worlds.data),
      ...designLinkTargets(design.data.documents, t("Макет")),
    ],
    [tasks, worlds.data, design.data, t],
  );
  const open = (kind: Exclude<LinkKind, "note">, id: string) => {
    if (kind === "card") {
      const at = cardLocation(tasks, id);
      if (at) navigation.toCard(at.boardId, at.cardId);
    } else if (kind === "design") {
      if (!isLinkableDesign(design.data.documents, id)) return;
      navigation.toSection("design");
      void design.actions.open(id);
    } else {
      const at = starLocation(worlds.data, id);
      if (!at) return;
      navigation.toSection("worlds");
      void worlds.actions.changeSpace(at.spaceId).then(() => {
        worlds.actions.enter(at.rootId);
        worlds.actions.select(at.nodeId);
      });
    }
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
      ...noteLinkTargets(notes.data.notes, {
        untitled: t("Без названия"),
        context: t("Заметка"),
      }),
      ...others.targets,
    ],
    [notes.data.notes, others.targets, t],
  );
  const links: WorkspaceLinks = {
    targets: () => targets,
    open: (kind, id) => {
      if (kind !== "note") return others.open(kind, id);
      if (!isLinkableNote(notes.data.notes, id)) return;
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
