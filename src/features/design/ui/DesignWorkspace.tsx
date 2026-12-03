// Design main area: the list of designs with search and commands, or the
// open design in the editor.
import { PenTool, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { WorkspaceTopbar } from "../../../app/presentation/WorkspaceTopbar";
import { SectionLoading } from "../../../app/presentation/SectionLoading";
import { useDesignModel } from "../presentation/DesignProvider";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { DesignCard } from "./DesignCard";
import { DesignEditor } from "./DesignEditor";
import { DesignEditorMissing, DesignEmpty } from "./DesignEmpty";
import "./design.css";

const titles = {
  all: "Все макеты",
  archive: "Архив макетов",
  trash: "Корзина",
} as const;

export function DesignWorkspace() {
  const vm = useDesignModel(),
    t = useTranslator(),
    open = vm.editorAvailable ? vm.openDocument : null,
    viewTitle = t(titles[vm.view]);
  return (
    <>
      <WorkspaceTopbar
        icon={<PenTool size={16} />}
        section={t("Дизайн")}
        item={open ? open.title : viewTitle}
        pending={vm.pending}
      />
      {!vm.loaded ? (
        <SectionLoading
          label={t("Открываем макеты…")}
          error={vm.error}
          onRetry={vm.retryLoad}
        />
      ) : open ? (
        <DesignEditor key={open.id} document={open} />
      ) : (
        <div className="design-workspace">
          <div className="board-toolbar">
            <div className="board-heading">
              <h1>{viewTitle}</h1>
            </div>
            <div className="board-tools design-tools">
              {vm.view === "trash" ? (
                <button
                  type="button"
                  className="quiet-button danger"
                  disabled={!vm.counts.trash}
                  onClick={() => void vm.actions.emptyTrash()}
                >
                  <Trash2 size={15} />
                  {t("Очистить корзину")}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="quiet-button"
                    onClick={() => void vm.actions.importFiles()}
                  >
                    <Upload size={15} />
                    {t("Импорт .fig")}
                  </button>
                  <button
                    type="button"
                    className="primary"
                    disabled={!vm.editorAvailable}
                    onClick={() => void vm.actions.create()}
                  >
                    <Plus size={15} />
                    {t("Новый макет")}
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="board-filterbar">
            <label className="search-input">
              <Search size={15} />
              <input
                aria-label={t("Поиск макетов")}
                placeholder={t("Найти макет…")}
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
          </div>
          <div className="design-scroll">
            {!vm.editorAvailable && <DesignEditorMissing />}
            {vm.documents.length === 0 ? (
              <DesignEmpty />
            ) : (
              <div className="design-grid">
                {vm.documents.map((d) => (
                  <DesignCard key={d.id} document={d} />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
