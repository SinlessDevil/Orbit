// Header of the Worlds screen: location and save state, then one compact row
// with the metrics of the Design editor bar — title, the branch path (only
// inside a branch), search and node list, then view switch and actions
// (undo, Arrange, new star, menu).
import { WorkspaceTopbar } from "../../../app/presentation/WorkspaceTopbar";
import {
  Box,
  ChevronRight,
  Home,
  MoreHorizontal,
  FileText,
  Orbit,
  Plus,
  Search,
  Sparkles,
  Square,
  Star,
  Undo2,
  X,
} from "lucide-react";
import type { WorldsViewModel } from "../presentation/useWorlds";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";

export function WorldsHeader({
  vm,
  outline,
  onOutline,
}: {
  vm: WorldsViewModel;
  outline: boolean;
  onOutline: (open: boolean) => void;
}) {
  const t = useTranslator();
  const space = vm.space!;
  return (
    <>
      <WorkspaceTopbar
        icon={<Orbit size={16} />}
        section={t("Миры")}
        item={space.title}
        pending={vm.pending}
      />
      <div className="world-toolbar">
        <div className="world-heading">
          <h1>{space.title}</h1>
          <button
            type="button"
            className={
              "icon-button favorite " + (space.favorite ? "is-favorite" : "")
            }
            aria-label={t("Избранное")}
            aria-pressed={space.favorite}
            onClick={() => vm.actions.toggleFavorite()}
          >
            <Star size={17} />
          </button>
        </div>
        {vm.breadcrumbs.length > 1 && (
          <nav className="world-breadcrumbs" aria-label={t("Путь ветки")}>
            {vm.breadcrumbs.map((n, i) => (
              <span key={n.id}>
                {i > 0 && <ChevronRight size={12} />}
                <button type="button" onClick={() => vm.actions.enter(n.id)}>
                  {i === 0 && <Home size={13} />}
                  {n.title}
                </button>
              </span>
            ))}
          </nav>
        )}
        <div className="world-search-wrap">
          <label className="world-search">
            <Search size={14} />
            <input
              aria-label={t("Поиск узлов")}
              placeholder={t("Найти мысль…")}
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
          {vm.query && (
            <div className="world-search-results">
              {vm.searchResults.length ? (
                vm.searchResults.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      vm.actions.enter(space.rootId);
                      vm.actions.select(n.id);
                      vm.setQuery("");
                    }}
                  >
                    {n.title}
                  </button>
                ))
              ) : (
                <span>{t("Ничего не найдено")}</span>
              )}
            </div>
          )}
        </div>
        <button
          type="button"
          className="world-outline-toggle"
          aria-pressed={outline}
          onClick={() => onOutline(!outline)}
        >
          {t("Список узлов")} <span>{vm.allNodes.length}</span>
        </button>
        <div className="world-toolbar-actions">
          <div className="world-mode-switch" aria-label={t("Вид мира")}>
            <button
              type="button"
              aria-pressed={space.mode === "space"}
              onClick={() => void vm.actions.setMode("space")}
            >
              <Box size={14} />
              3D
            </button>
            <button
              type="button"
              aria-pressed={space.mode === "map"}
              onClick={() => void vm.actions.setMode("map")}
            >
              <Square size={13} />
              2D
            </button>
            <button
              type="button"
              aria-pressed={space.mode === "document"}
              onClick={() => void vm.actions.setMode("document")}
            >
              <FileText size={14} />
              {t("Документ")}
            </button>
          </div>
          {vm.actions.canUndoArrange && (
            <button
              type="button"
              className="quiet-button icon-only"
              aria-label={t("Отменить раскладку")}
              title={t("Отменить раскладку")}
              onClick={() => void vm.actions.undoArrange()}
            >
              <Undo2 size={16} />
            </button>
          )}
          <button
            type="button"
            className="quiet-button"
            title={t("Разложить ветки так, чтобы они не пересекались")}
            disabled={vm.allNodes.length < 2}
            onClick={() => void vm.actions.arrange()}
          >
            <Sparkles size={15} />
            {t("Разложить")}
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => void vm.actions.addNode()}
          >
            <Plus size={15} />
            {t("Новая звезда")}
          </button>
          <details className="popover">
            <summary aria-label={t("Меню мира")}>
              <MoreHorizontal size={19} />
            </summary>
            <div className="popover-panel">
              <button
                type="button"
                onClick={() => void vm.actions.renameSpace()}
              >
                {t("Переименовать мир")}
              </button>
              <button
                type="button"
                onClick={() => void vm.actions.archiveSpace()}
              >
                {t("В архив")}
              </button>
            </div>
          </details>
        </div>
      </div>
    </>
  );
}
