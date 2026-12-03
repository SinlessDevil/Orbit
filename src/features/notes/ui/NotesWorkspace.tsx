// Notes main area: location bar, toolbar (search, layout, new note), quick
// capture, the note sections and the open note editor.
import {
  Download,
  LayoutGrid,
  List,
  MoreHorizontal,
  NotebookPen,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Popover } from "../../../app/presentation/Popover";
import { WorkspaceTopbar } from "../../../app/presentation/WorkspaceTopbar";
import { SectionLoading } from "../../../app/presentation/SectionLoading";
import { useNotesModel } from "../presentation/NotesProvider";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { NoteGrid } from "./NoteGrid";
import { NewNoteMenu } from "./NewNoteMenu";
import { NoteCapture } from "./NoteCapture";
import { NoteEditor } from "./NoteEditor";
import { NotesEmpty } from "./NotesEmpty";
import "./notes.css";
import "./notes-editor.css";
import "./notes-features.css";

export function NotesWorkspace() {
  const vm = useNotesModel(),
    t = useTranslator(),
    { view, sections } = vm;
  const viewTitle =
    view.kind === "archive"
      ? t("Архив заметок")
      : view.kind === "trash"
        ? t("Корзина")
        : view.kind === "templates"
          ? t("Шаблоны")
          : view.kind === "label"
            ? vm.label?.name || ""
            : t("Все заметки");
  const live = view.kind === "all" || view.kind === "label";
  return (
    <>
      <WorkspaceTopbar
        icon={<NotebookPen size={16} />}
        section={t("Заметки")}
        item={viewTitle}
        pending={vm.pending}
      />
      {!vm.loaded ? (
        <SectionLoading
          label={t("Открываем заметки…")}
          error={vm.error}
          onRetry={vm.actions.retryLoad}
        />
      ) : (
        <div className="notes-workspace">
          <div className="board-toolbar notes-toolbar">
            <div className="board-heading">
              <h1>{viewTitle}</h1>
            </div>
            <div className="board-tools">
              <div
                className="notes-layout-switch"
                role="group"
                aria-label={t("Вид заметок")}
              >
                <button
                  type="button"
                  aria-pressed={vm.layout === "grid"}
                  aria-label={t("Сетка")}
                  title={t("Сетка")}
                  onClick={() => vm.setLayout("grid")}
                >
                  <LayoutGrid size={15} />
                </button>
                <button
                  type="button"
                  aria-pressed={vm.layout === "list"}
                  aria-label={t("Список")}
                  title={t("Список")}
                  onClick={() => vm.setLayout("list")}
                >
                  <List size={15} />
                </button>
              </div>
              <Popover
                className="notes-more"
                ariaLabel={t("Меню заметок")}
                label={<MoreHorizontal size={18} />}
              >
                <button
                  type="button"
                  onClick={() => void vm.actions.exportMarkdown()}
                >
                  <Download size={15} />
                  {t("Экспорт в Markdown")}
                </button>
                <button
                  type="button"
                  onClick={() => void vm.actions.importMarkdown()}
                >
                  <Upload size={15} />
                  {t("Импорт из Markdown")}
                </button>
              </Popover>
              {view.kind === "trash" ? (
                <button
                  type="button"
                  className="quiet-button danger"
                  disabled={!sections.total}
                  onClick={() => void vm.actions.emptyTrash()}
                >
                  <Trash2 size={15} />
                  {t("Очистить корзину")}
                </button>
              ) : (
                <NewNoteMenu />
              )}
            </div>
          </div>
          <div className="board-filterbar">
            <label className="search-input">
              <Search size={15} />
              <input
                aria-label={t("Поиск заметок")}
                placeholder={t("Найти в заметках…")}
                value={vm.query}
                onChange={(e) => vm.setQuery(e.target.value)}
              />
              {vm.query && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t("Очистить поиск")}
                  onClick={() => vm.setQuery("")}
                >
                  <X size={13} />
                </button>
              )}
            </label>
            {view.kind === "templates" && (
              <span className="notes-hint">
                {t(
                  "Шаблоны — заготовки для новых заметок. Сохраните любую заметку как шаблон кнопкой в её окне.",
                )}
              </span>
            )}
            {view.kind === "trash" && (
              <span className="notes-hint">
                {t(
                  "Заметки из корзины можно восстановить, пока вы не удалите их навсегда.",
                )}
              </span>
            )}
          </div>
          <div className="notes-scroll">
            {live && <NoteCapture />}
            {sections.total === 0 ? (
              <NotesEmpty />
            ) : (
              <>
                <NoteGrid
                  title={sections.pinned.length ? t("Закреплённые") : undefined}
                  notes={sections.pinned}
                  sortable={!vm.query}
                />
                <NoteGrid
                  title={sections.pinned.length ? t("Остальные") : undefined}
                  notes={sections.others}
                  sortable={!vm.query}
                />
              </>
            )}
          </div>
        </div>
      )}
      {vm.openNote && <NoteEditor key={vm.openNote.id} note={vm.openNote} />}
    </>
  );
}
