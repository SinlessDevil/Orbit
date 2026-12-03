// App sidebar: brand, mode switch, the active system's navigation and
// shell actions (archive, settings).
import type { ReactNode } from "react";
import {
  NotebookPen,
  Orbit,
  PanelsTopLeft,
  PenTool,
  Settings2,
} from "lucide-react";
import { useTranslator } from "../platform/localization/presentation/LanguageProvider";
import { BrandMark } from "./BrandMark";
import { SidebarOrbit } from "./OrbitBackdrop";

export type WorkspaceMode = "tasks" | "notes" | "worlds" | "design";

export function AppSidebar({
  mode,
  onMode,
  onHome,
  archiveAction,
  onSettings,
  children,
}: {
  mode: WorkspaceMode;
  onMode: (mode: WorkspaceMode) => void;
  onHome: () => void;
  /** Archive action of the active system, rendered in one shared footer slot. */
  archiveAction: ReactNode;
  onSettings: () => void;
  /** Navigation of the active system. */
  children: ReactNode;
}) {
  const translateText = useTranslator();
  return (
    <aside className="sidebar">
      <SidebarOrbit />
      <button type="button" className="brand" onClick={onHome}>
        <span className="brand-mark">
          <BrandMark size={36} />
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
          aria-pressed={mode === "notes"}
          onClick={() => onMode("notes")}
        >
          <NotebookPen size={14} />
          {translateText("Заметки")}
        </button>
        <button
          type="button"
          aria-pressed={mode === "worlds"}
          onClick={() => onMode("worlds")}
        >
          <Orbit size={14} />
          {translateText("Миры")}
        </button>
        <button
          type="button"
          aria-pressed={mode === "design"}
          onClick={() => onMode("design")}
        >
          <PenTool size={14} />
          {translateText("Дизайн")}
        </button>
      </nav>
      {children}
      <div className="sidebar-bottom">
        {archiveAction}
        <button type="button" onClick={onSettings}>
          <Settings2 size={16} />
          {translateText("Настройки")}
        </button>
        <div className="local-status">
          <span className="local-dot" />
          {translateText("Локальное пространство")}
        </div>
      </div>
    </aside>
  );
}
