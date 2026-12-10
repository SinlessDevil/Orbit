// App sidebar: brand, mode switch, the active system's navigation and
// shell actions (archive, settings), and the handle that resizes it. A narrow
// sidebar shows the sections as icons (container query in 02-shell.css).
import type { CSSProperties, ReactNode } from "react";
import {
  BookOpen,
  NotebookPen,
  Orbit,
  PanelsTopLeft,
  PenTool,
  Settings2,
} from "lucide-react";
import { useTranslator } from "../platform/localization/presentation/LanguageProvider";
import { BrandMark } from "./BrandMark";
import { APP_NAME } from "../shared/brand";
import { SidebarOrbit } from "./OrbitBackdrop";
import { useSidebarWidth } from "./useSidebarWidth";

export type WorkspaceMode =
  "tasks" | "notes" | "worlds" | "design" | "resources";

export function AppSidebar({
  mode,
  onMode,
  onHome,
  archiveAction,
  onSettings,
  width: savedWidth,
  onWidth,
  children,
}: {
  mode: WorkspaceMode;
  onMode: (mode: WorkspaceMode) => void;
  onHome: () => void;
  /** Archive action of the active system, rendered in one shared footer slot. */
  archiveAction: ReactNode;
  onSettings: () => void;
  /** Saved width of the column and the command that keeps a new one. */
  width: number;
  onWidth: (width: number) => Promise<unknown>;
  /** Navigation of the active system. */
  children: ReactNode;
}) {
  const translateText = useTranslator();
  const resize = useSidebarWidth(savedWidth, onWidth);
  const section = (label: string) => (
    <span className="workspace-mode-label">{translateText(label)}</span>
  );
  return (
    <aside
      className="sidebar"
      style={{ "--sidebar-width": resize.width + "px" } as CSSProperties}
    >
      <SidebarOrbit />
      <button type="button" className="brand" onClick={onHome}>
        <span className="brand-mark">
          <BrandMark size={36} />
        </span>
        <span>{APP_NAME}</span>
      </button>
      <nav
        className="workspace-mode-nav"
        aria-label={translateText("Рабочие пространства")}
      >
        <button
          type="button"
          aria-pressed={mode === "tasks"}
          title={translateText("Задачи")}
          onClick={() => onMode("tasks")}
        >
          <PanelsTopLeft size={14} />
          {section("Задачи")}
        </button>
        <button
          type="button"
          aria-pressed={mode === "notes"}
          title={translateText("Заметки")}
          onClick={() => onMode("notes")}
        >
          <NotebookPen size={14} />
          {section("Заметки")}
        </button>
        <button
          type="button"
          aria-pressed={mode === "worlds"}
          title={translateText("Миры")}
          onClick={() => onMode("worlds")}
        >
          <Orbit size={14} />
          {section("Миры")}
        </button>
        <button
          type="button"
          aria-pressed={mode === "design"}
          title={translateText("Дизайн")}
          onClick={() => onMode("design")}
        >
          <PenTool size={14} />
          {section("Дизайн")}
        </button>
        {/* The library spans the row: a place to take things from, not a
            fifth kind of document. */}
        <button
          type="button"
          className="workspace-mode-wide"
          aria-pressed={mode === "resources"}
          title={translateText("Ресурсы")}
          onClick={() => onMode("resources")}
        >
          <BookOpen size={15} />
          {section("Ресурсы")}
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
      <div
        className="sidebar-resizer"
        aria-label={translateText("Ширина левой колонки")}
        title={translateText(
          "Перетащите, чтобы изменить ширину; двойной щелчок — по умолчанию",
        )}
        {...resize.handle}
      />
    </aside>
  );
}
