// The catalog's items: search, filters, play mode and tile size, then the
// grid grouped by pack (drawn row by row as it scrolls, see ResourceGrid).
import { Search, X } from "lucide-react";
import { useResourcesModel } from "../presentation/ResourcesProvider";
import type { ResourceFilter } from "../presentation/resourceSelectors";
import type { PlayMode, TileSize } from "../presentation/useResources";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { Select } from "../../../app/presentation/Select";
import { ResourceGrid } from "./ResourceGrid";

const FILTERS: { value: ResourceFilter; label: string }[] = [
  { value: "all", label: "Все" },
  { value: "loop", label: "Луп" },
  { value: "once", label: "Разовые" },
  { value: "ui", label: "Для UI" },
];
const PLAY: { value: PlayMode; label: string }[] = [
  { value: "hover", label: "При наведении" },
  { value: "always", label: "Всегда" },
];
const SIZES: TileSize[] = ["s", "m", "l"];

export function ResourceItemsTab() {
  const vm = useResourcesModel(),
    t = useTranslator();
  return (
    <>
      <div className="resource-toolbar">
        <label className="search-input">
          <Search size={15} />
          <input
            aria-label={t("Поиск ресурсов")}
            placeholder={t("Поиск: огонь, искры, взрыв…")}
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
        <div className="resource-chips" role="group" aria-label={t("Фильтр")}>
          {FILTERS.map((f) => (
            <button
              type="button"
              key={f.value}
              className="resource-chip"
              aria-pressed={vm.filter === f.value}
              onClick={() => vm.setFilter(f.value)}
            >
              {t(f.label)}
            </button>
          ))}
        </div>
        {vm.packs.length > 1 && (
          <Select
            label={t("Пак")}
            value={vm.pack}
            options={[
              { value: "", label: t("Все паки") },
              ...vm.packs.map((p) => ({ value: p, label: p })),
            ]}
            onChange={vm.setPack}
          />
        )}
        <span className="resource-spacer" />
        <div
          className="resource-seg"
          role="group"
          aria-label={t("Когда проигрывать превью")}
        >
          {PLAY.map((p) => (
            <button
              type="button"
              key={p.value}
              aria-pressed={vm.playMode === p.value}
              onClick={() => vm.setPlayMode(p.value)}
            >
              {t(p.label)}
            </button>
          ))}
        </div>
        <div
          className="resource-seg"
          role="group"
          aria-label={t("Размер плиток")}
        >
          {SIZES.map((s) => (
            <button
              type="button"
              key={s}
              aria-pressed={vm.tileSize === s}
              onClick={() => vm.setTileSize(s)}
            >
              {s.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      {vm.items.length === 0 ? (
        <p className="resource-hint">
          {vm.catalog?.items.length
            ? t("Ничего не найдено.")
            : t(
                "В каталоге пока нет ресурсов. Ресурс — это подпапка с manifest.json, превью и файлами; их раскладывает лаборатория.",
              )}
        </p>
      ) : (
        <ResourceGrid
          groups={vm.groups}
          tileSize={vm.tileSize}
          playMode={vm.playMode}
          openId={vm.openItem?.id ?? null}
          onOpen={vm.open}
        />
      )}
    </>
  );
}
