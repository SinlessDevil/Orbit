// Composes the shared sidebar action with the active system's archive.
import { createPortal } from "react-dom";
import { Archive } from "lucide-react";
import { useWorldsModel } from "../../features/worlds/presentation/WorldsProvider";
import { WorldsArchivePanel } from "../../features/worlds/ui/WorldsArchivePanel";
import { useNotesModel } from "../../features/notes/presentation/NotesProvider";
import { useDesignModel } from "../../features/design/presentation/DesignProvider";
import { useTranslator } from "../../platform/localization/presentation/LanguageProvider";
import type { WorkspaceMode } from "../../renderer/AppSidebar";

export function WorkspaceArchiveAction({
  mode,
  onTasksArchive,
}: {
  mode: WorkspaceMode;
  onTasksArchive: () => void;
}) {
  const ideas = useWorldsModel(),
    notes = useNotesModel(),
    design = useDesignModel();
  const t = useTranslator();
  // The library has no archive: its folders are the user's own files.
  if (mode === "resources") return null;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (mode === "tasks") onTasksArchive();
          else if (mode === "notes") notes.setView({ kind: "archive" });
          else if (mode === "design") {
            void design.actions.close();
            design.setView("archive");
          } else ideas.setArchiveOpen(true);
        }}
      >
        <Archive size={16} />
        {t("Архив")}
      </button>
      {mode === "worlds" &&
        ideas.archiveOpen &&
        createPortal(
          <WorldsArchivePanel onClose={() => ideas.setArchiveOpen(false)} />,
          document.body,
        )}
    </>
  );
}
