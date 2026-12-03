import { lazy, Suspense, useState } from "react";
import {
  Box,
  Check,
  ChevronRight,
  Home,
  Link2,
  LoaderCircle,
  MoreHorizontal,
  Network,
  Orbit,
  Plus,
  Search,
  Star,
  X,
} from "lucide-react";
import { useConstellationsModel } from "../presentation/ConstellationsProvider";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { NodeInspector } from "./NodeInspector";
import "./constellations.css";
import "./constellations-inspector.css";
import "./constellations-space.css";
import "./constellations-map.css";
const Space = lazy(() =>
  import("./SpaceCanvas3D").then((m) => ({ default: m.SpaceCanvas3D })),
);
const Map = lazy(() =>
  import("./MapCanvas").then((m) => ({ default: m.MapCanvas })),
);
export function ConstellationsWorkspace() {
  const vm = useConstellationsModel(),
    t = useTranslator(),
    [outline, setOutline] = useState(false);
  if (!vm.loaded)
    return (
      <div className="const-loading" role="status">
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
            {t("Открываем созвездия…")}
          </>
        )}
      </div>
    );
  if (!vm.space)
    return (
      <main className="const-empty">
        <span className="const-empty-orbit">
          <Orbit size={43} strokeWidth={1} />
        </span>
        <span className="eyebrow">{t("ПРОСТРАНСТВО ДЛЯ БОЛЬШОЙ ИДЕИ")}</span>
        <h1>{t("У каждой идеи своя вселенная")}</h1>
        <p>
          {t(
            "Создайте пространство. Разложите идею на звёзды, соедините мысли и добавьте тексты и изображения.",
          )}
        </p>
        <button
          type="button"
          className="primary"
          onClick={() => void vm.actions.createSpace()}
        >
          <Plus size={17} />
          {t("Создать пространство")}
        </button>
      </main>
    );
  return (
    <div className="constellations-workspace">
      <header className="workspace-topbar">
        <div className="workspace-location">
          <Orbit size={16} />
          {t("Созвездия")}
          <span>/</span>
          <span>{vm.space.title}</span>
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
          <h1>{vm.space.title}</h1>
          <button
            type="button"
            className={
              "icon-button favorite " + (vm.space.favorite ? "is-favorite" : "")
            }
            aria-label={t("Избранное")}
            aria-pressed={vm.space.favorite}
            onClick={vm.actions.toggleFavorite}
          >
            <Star size={17} />
          </button>
        </div>
        <div className="const-toolbar-actions">
          <div className="const-mode-switch" aria-label={t("Вид пространства")}>
            <button
              type="button"
              aria-pressed={vm.space.mode === "space"}
              onClick={() => void vm.actions.setMode("space")}
            >
              <Box size={14} />
              3D
            </button>
            <button
              type="button"
              aria-pressed={vm.space.mode === "map"}
              onClick={() => void vm.actions.setMode("map")}
            >
              <Network size={14} />
              {t("Карта")}
            </button>
          </div>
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
                      vm.actions.enter(vm.space!.rootId);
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
          onClick={() => setOutline(!outline)}
        >
          {t("Список узлов")} <span>{vm.allNodes.length}</span>
        </button>
      </div>
      {vm.linkFrom && (
        <div className="const-link-hint">
          <Link2 size={14} />
          {t("Выберите вторую звезду, чтобы создать связь.")}
          <button type="button" onClick={() => vm.setLinkFrom(null)}>
            {t("Отмена")}
          </button>
        </div>
      )}
      <div
        className={
          "const-stage " +
          (vm.selected ? "has-reader" : "") +
          (vm.reading ? "reading" : "")
        }
      >
        <div className="const-universe">
          <Suspense
            fallback={
              <div className="const-loading">
                <LoaderCircle className="spinner" size={20} />
              </div>
            }
          >
            {vm.space.mode === "space" ? (
              <Space
                key={vm.space.id + ":" + vm.scope?.id}
                nodes={vm.nodes}
                links={vm.links}
                attachments={vm.data.attachments}
                rootId={vm.scope?.id || vm.space.rootId}
                selectedId={vm.selected?.id || null}
                camera={vm.space.camera}
                focus={vm.focus}
                onSelect={vm.actions.select}
                onEnter={vm.actions.enter}
                onMove={vm.actions.moveNode}
                onCamera={vm.actions.saveCamera}
                onFallback={() => void vm.actions.setMode("map")}
              />
            ) : (
              <Map key={vm.space.id + ":" + vm.scope?.id} vm={vm} />
            )}
          </Suspense>
          {outline && (
            <div className="const-node-outline" aria-label={t("Список узлов")}>
              {vm.allNodes.map((n) => (
                <button
                  type="button"
                  key={n.id}
                  aria-label={t("Найти узел ") + n.title}
                  onClick={() => {
                    vm.actions.enter(vm.space!.rootId);
                    vm.actions.select(n.id);
                  }}
                >
                  <span
                    style={{
                      background:
                        n.id === vm.space!.rootId ? "#f5cb8f" : "#b59be7",
                    }}
                  />
                  {n.title}
                </button>
              ))}
            </div>
          )}
        </div>
        {vm.selected && <NodeInspector key={vm.selected.id} vm={vm} />}
      </div>
    </div>
  );
}
