// Notes main area: location bar, toolbar (search, layout, new note), quick
// capture, the note sections and the open note editor.
import {
  Check,
  LayoutGrid,
  List,
  LoaderCircle,
  NotebookPen,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useNotesModel } from "../presentation/NotesProvider";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { NoteGrid } from "./NoteGrid";
import { NoteCapture } from "./NoteCapture";
import { NoteEditor } from "./NoteEditor";
import { NotesEmpty } from "./NotesEmpty";
import "./notes.css";
import "./notes-editor.css";

export function NotesWorkspace() {
  const vm = useNotesModel(),
    t = useTranslator(),
    { view, sections } = vm;
  const viewTitle =
    view.kind === "archive"
      ? t("Архив заметок")
      : view.kind === "trash"
        ? t("Корзина")
        : view.kind === "label"
          ? vm.label?.name || ""
          : t("Все заметки");
  const live = view.kind === "all" || view.kind === "label";
  return (
    <>
      <header className="workspace-topbar">
        <div className="workspace-location">
          <NotebookPen size={16} />
          {t("Заметки")}
          <span>/</span>
          <span>{viewTitle}</span>
        </div>
        <div className="autosave-state" role="status">
          {vm.pending ? (
            <>
              <LoaderCircle size={13} className="spinner" />
              {t("Сохранение…")}
            </>
          ) : (
            <>
              <Check size={13} />
              {t("Сохранено на компьютере")}
            </>
          )}
        </div>
      </header>
      {!vm.loaded ? (
        <div className="const-loading notes-loading" role="status">
          {vm.error ? (
            <>
              <span>{vm.error}</span>
              <button type="button" onClick={vm.actions.retryLoad}>
                {t("Повторить")}
              </button>
            </>
          ) : (
            <>
              <LoaderCircle className="spinner" size={19} />
              {t("Открываем заметки…")}
            </>
          )}
        </div>
      ) : (
        <div className="notes-workspace">
          <div className="board-toolbar notes-toolbar">
            <div className="board-heading">
              <h1>{viewTitle}</h1>
            </div>
            <div className="board-tools">
              <div
                className="segmented"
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
                <button
                  type="button"
                  className="primary"
                  onClick={() => void vm.actions.createAndOpen()}
                >
                  <Plus size={16} />
                  {t("Новая заметка")}
                </button>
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
