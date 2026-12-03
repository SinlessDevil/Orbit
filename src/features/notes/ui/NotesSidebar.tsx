// Notes navigation in the shared sidebar: views (all, archive, trash,
// templates) and
// labels with counters and a small menu each.
import {
  Archive,
  LayoutTemplate,
  MoreHorizontal,
  NotebookPen,
  Plus,
  Tag,
  Trash2,
} from "lucide-react";
import type { ReactNode } from "react";
import { NOTE_COLORS } from "../contracts";
import { useNotesModel } from "../presentation/NotesProvider";
import type { NotesView } from "../presentation/noteSelectors";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { Popover } from "../../../app/presentation/Popover";
import { colorName } from "./noteColors";

function NavItem({
  selected,
  icon,
  label,
  count,
  onClick,
}: {
  selected: boolean;
  icon: ReactNode;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={"board-nav-item " + (selected ? "selected" : "")}
      aria-current={selected ? "page" : undefined}
      onClick={onClick}
    >
      {icon}
      <span>{label}</span>
      {count > 0 && <span className="notes-nav-count">{count}</span>}
    </button>
  );
}

export function NotesSidebar() {
  const vm = useNotesModel(),
    t = useTranslator(),
    { views, labels } = vm.counts;
  const is = (v: NotesView) =>
    vm.view.kind === v.kind &&
    (v.kind !== "label" || (vm.view.kind === "label" && vm.view.id === v.id));
  return (
    <>
      <div className="sidebar-section-label">
        <span>{t("ЗАМЕТКИ")}</span>
        <button
          type="button"
          className="icon-button"
          aria-label={t("Новая заметка")}
          onClick={() => void vm.actions.createAndOpen()}
        >
          <Plus size={17} />
        </button>
      </div>
      <nav className="board-navigation" aria-label={t("Разделы заметок")}>
        <div className="nav-section">
          <NavItem
            selected={is({ kind: "all" })}
            icon={<NotebookPen size={15} />}
            label={t("Все заметки")}
            count={views.all}
            onClick={() => vm.setView({ kind: "all" })}
          />
          <NavItem
            selected={is({ kind: "archive" })}
            icon={<Archive size={15} />}
            label={t("Архив заметок")}
            count={views.archive}
            onClick={() => vm.setView({ kind: "archive" })}
          />
          <NavItem
            selected={is({ kind: "trash" })}
            icon={<Trash2 size={15} />}
            label={t("Корзина")}
            count={views.trash}
            onClick={() => vm.setView({ kind: "trash" })}
          />
          <NavItem
            selected={is({ kind: "templates" })}
            icon={<LayoutTemplate size={15} />}
            label={t("Шаблоны")}
            count={views.templates}
            onClick={() => vm.setView({ kind: "templates" })}
          />
        </div>
        <div className="nav-section">
          <div className="nav-section-title notes-labels-title">
            {t("МЕТКИ")}
            <button
              type="button"
              className="icon-button"
              aria-label={t("Новая метка")}
              onClick={() => void vm.actions.createLabel()}
            >
              <Plus size={14} />
            </button>
          </div>
          {vm.data.labels.length === 0 && (
            <p className="notes-nav-hint">
              {t("Метки помогают собирать заметки по темам.")}
            </p>
          )}
          {vm.data.labels.map((l) => (
            <div className="notes-label-row" key={l.id}>
              <NavItem
                selected={is({ kind: "label", id: l.id })}
                icon={<Tag size={15} className={"tint-" + l.color} />}
                label={l.name}
                count={labels.get(l.id) || 0}
                onClick={() => vm.setView({ kind: "label", id: l.id })}
              />
              <Popover
                className="notes-label-menu"
                ariaLabel={t("Меню метки {name}", { name: l.name })}
                label={<MoreHorizontal size={15} />}
              >
                <button
                  type="button"
                  onClick={() => void vm.actions.renameLabel(l.id, l.name)}
                >
                  {t("Переименовать")}
                </button>
                <div
                  className="notes-color-row"
                  role="group"
                  aria-label={t("Цвет метки")}
                >
                  {NOTE_COLORS.filter((c) => c !== "default").map((c) => (
                    <button
                      type="button"
                      key={c}
                      className={"notes-swatch tint-" + c}
                      aria-label={t(colorName[c])}
                      aria-pressed={l.color === c}
                      onClick={() => vm.actions.recolorLabel(l.id, c)}
                    />
                  ))}
                </div>
                <hr />
                <button
                  type="button"
                  className="danger-text"
                  onClick={() => void vm.actions.deleteLabel(l.id, l.name)}
                >
                  {t("Удалить метку")}
                </button>
              </Popover>
            </div>
          ))}
        </div>
      </nav>
      <button
        type="button"
        className="sidebar-add"
        onClick={() => void vm.actions.createAndOpen()}
      >
        <Plus size={16} />
        {t("Новая заметка")}
      </button>
    </>
  );
}
