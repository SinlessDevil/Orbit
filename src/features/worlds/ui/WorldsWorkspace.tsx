import { lazy, Suspense, useState } from "react";
import { Link2, LoaderCircle, Orbit, Plus } from "lucide-react";
import { useWorldsModel } from "../presentation/WorldsProvider";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { SectionLoading } from "../../../app/presentation/SectionLoading";
import { NodeInspector } from "./NodeInspector";
import { WorldsHeader } from "./WorldsHeader";
import { WorldDocument } from "./WorldDocument";
import "./worlds.css";
import "./worlds-inspector.css";
import "./worlds-space.css";
import "./worlds-map.css";
import "./worlds-document.css";
const Space = lazy(() =>
  import("./SpaceCanvas3D").then((m) => ({ default: m.SpaceCanvas3D })),
);
const Map = lazy(() =>
  import("./MapCanvas").then((m) => ({ default: m.MapCanvas })),
);
export function WorldsWorkspace() {
  const vm = useWorldsModel(),
    t = useTranslator(),
    [outline, setOutline] = useState(false);
  if (!vm.loaded)
    return (
      <SectionLoading
        className="world-loading"
        label={t("Открываем миры…")}
        error={vm.error}
        onRetry={vm.actions.retryLoad}
      />
    );
  if (!vm.space)
    return (
      <main className="world-empty">
        <span className="world-empty-orbit">
          <Orbit size={43} strokeWidth={1} />
        </span>
        <span className="eyebrow">{t("МИР ДЛЯ ВАШЕЙ ИГРЫ")}</span>
        <h1>{t("У каждой игры свой мир")}</h1>
        <p>
          {t(
            "Создайте мир. Разложите сценарии, механики и идеи на звёзды, соедините их и добавьте тексты и изображения.",
          )}
        </p>
        <button
          type="button"
          className="primary"
          onClick={() => void vm.actions.createSpace()}
        >
          <Plus size={17} />
          {t("Создать мир")}
        </button>
      </main>
    );
  return (
    <div className="worlds-workspace">
      <WorldsHeader vm={vm} outline={outline} onOutline={setOutline} />
      {vm.linkFrom && (
        <div className="world-link-hint">
          <Link2 size={14} />
          {t("Выберите вторую звезду, чтобы создать связь.")}
          <button type="button" onClick={() => vm.setLinkFrom(null)}>
            {t("Отмена")}
          </button>
        </div>
      )}
      <div
        className={
          "world-stage " +
          (vm.selected ? "has-reader" : "") +
          (vm.reading ? "reading" : "")
        }
      >
        <div className="world-universe">
          <Suspense
            fallback={
              <div className="world-loading">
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
                fitRevision={vm.layoutRevision}
                onSelect={vm.actions.select}
                onEnter={vm.actions.enter}
                onMove={vm.actions.moveNode}
                onCamera={vm.actions.saveCamera}
                onFallback={() => void vm.actions.setMode("map")}
              />
            ) : vm.space.mode === "document" ? (
              <WorldDocument vm={vm} />
            ) : (
              <Map key={vm.space.id + ":" + vm.scope?.id} vm={vm} />
            )}
          </Suspense>
          {outline && (
            <div className="world-node-outline" aria-label={t("Список узлов")}>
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
