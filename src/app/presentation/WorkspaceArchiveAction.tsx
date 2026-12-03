// Composes the shared sidebar action with the active system's archive.
import { createPortal } from "react-dom";
import { Archive } from "lucide-react";
import { useConstellationsModel } from "../../features/constellations/presentation/ConstellationsProvider";
import { ConstellationsArchivePanel } from "../../features/constellations/ui/ConstellationsArchivePanel";
import { useNotesModel } from "../../features/notes/presentation/NotesProvider";
import { useTranslator } from "../../platform/localization/presentation/LanguageProvider";
import type { WorkspaceMode } from "../../renderer/AppSidebar";

export function WorkspaceArchiveAction({
  mode,
  onTasksArchive,
}: {
  mode: WorkspaceMode;
  onTasksArchive: () => void;
}) {
  const ideas = useConstellationsModel(),
    notes = useNotesModel();
  const t = useTranslator();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (mode === "tasks") onTasksArchive();
          else if (mode === "notes") notes.setView({ kind: "archive" });
          else ideas.setArchiveOpen(true);
        }}
      >
        <Archive size={16} />
        {t("Архив")}
      </button>
      {mode === "constellations" &&
        ideas.archiveOpen &&
        createPortal(
          <ConstellationsArchivePanel
            onClose={() => ideas.setArchiveOpen(false)}
          />,
          document.body,
        )}
    </>
  );
}
