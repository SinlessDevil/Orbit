import { lazy, Suspense, useState } from "react";
import { Link2, LoaderCircle, Orbit, Plus } from "lucide-react";
import { useConstellationsModel } from "../presentation/ConstellationsProvider";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { NodeInspector } from "./NodeInspector";
import { ConstellationsHeader } from "./ConstellationsHeader";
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
      <ConstellationsHeader vm={vm} outline={outline} onOutline={setOutline} />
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
                fitRevision={vm.layoutRevision}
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
