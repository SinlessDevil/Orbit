// Header of the Constellations screen with the same rows and metrics as the
// Tasks board: location and save state, title with view switch and actions
// (Arrange, undo, new star, menu), then breadcrumbs, search and node list.
import {
  Box,
  Check,
  ChevronRight,
  Home,
  LoaderCircle,
  MoreHorizontal,
  Network,
  Orbit,
  Plus,
  Search,
  Sparkles,
  Star,
  Undo2,
  X,
} from "lucide-react";
import type { ConstellationsViewModel } from "../presentation/useConstellations";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";

export function ConstellationsHeader({
  vm,
  outline,
  onOutline,
}: {
  vm: ConstellationsViewModel;
  outline: boolean;
  onOutline: (open: boolean) => void;
}) {
  const t = useTranslator();
  const space = vm.space!;
  return (
    <>
      <header className="workspace-topbar">
        <div className="workspace-location">
          <Orbit size={16} />
          {t("Созвездия")}
          <span>/</span>
          <span>{space.title}</span>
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
      <div className="const-toolbar">
        <div className="const-heading">
          <h1>{space.title}</h1>
          <button
            type="button"
            className={
              "icon-button favorite " + (space.favorite ? "is-favorite" : "")
            }
            aria-label={t("Избранное")}
            aria-pressed={space.favorite}
            onClick={vm.actions.toggleFavorite}
          >
            <Star size={17} />
          </button>
        </div>
        <div className="const-toolbar-actions">
          <div className="const-mode-switch" aria-label={t("Вид пространства")}>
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
              <Network size={14} />
              {t("Карта")}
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
            <summary aria-label={t("Меню пространства")}>
              <MoreHorizontal size={19} />
            </summary>
            <div className="popover-panel">
              <button
                type="button"
                onClick={() => void vm.actions.renameSpace()}
              >
                {t("Переименовать пространство")}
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
      <div className="const-map-toolbar">
        <nav className="const-breadcrumbs" aria-label={t("Путь ветки")}>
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
        <div className="const-search-wrap">
          <label className="const-search">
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
            <div className="const-search-results">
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
          className="const-outline-toggle"
          aria-pressed={outline}
          onClick={() => onOutline(!outline)}
        >
          {t("Список узлов")} <span>{vm.allNodes.length}</span>
        </button>
      </div>
    </>
  );
}
