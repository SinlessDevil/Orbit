// App sidebar: brand, mode switch, the active system's navigation and
// shell actions (archive, settings).
import type { ReactNode } from "react";
import { Archive, Orbit, PanelsTopLeft, Settings2 } from "lucide-react";
import { useTranslator } from "../platform/localization/presentation/LanguageProvider";

export type WorkspaceMode = "tasks" | "constellations";

export function AppSidebar({
  mode,
  onMode,
  onHome,
  onArchive,
  onSettings,
  children,
}: {
  mode: WorkspaceMode;
  onMode: (mode: WorkspaceMode) => void;
  onHome: () => void;
  /** Shown only in Tasks mode. */
  onArchive: () => void;
  onSettings: () => void;
  /** Navigation of the active system. */
  children: ReactNode;
}) {
  const translateText = useTranslator();
  return (
    <aside className="sidebar">
      <button type="button" className="brand" onClick={onHome}>
        <span className="brand-mark">
          <PanelsTopLeft size={20} />
        </span>
        <span>{translateText("Моё пространство")}</span>
      </button>
      <nav
        className="workspace-mode-nav"
        aria-label={translateText("Рабочие пространства")}
      >
        <button
          type="button"
          aria-pressed={mode === "tasks"}
          onClick={() => onMode("tasks")}
        >
          <PanelsTopLeft size={14} />
          {translateText("Задачи")}
        </button>
        <button
          type="button"
          aria-pressed={mode === "constellations"}
          onClick={() => onMode("constellations")}
        >
          <Orbit size={14} />
          {translateText("Созвездия")}
        </button>
      </nav>
      {children}
      <div className="sidebar-bottom">
        {mode === "tasks" && (
          <button type="button" onClick={onArchive}>
            <Archive size={16} />
            {translateText("Архив")}
          </button>
        )}
        <button type="button" onClick={onSettings}>
          <Settings2 size={16} />
          {translateText("Настройки и данные")}
        </button>
        <div className="local-status">
          <span className="local-dot" />
          {translateText("Локальное пространство")}
        </div>
      </div>
    </aside>
  );
}
