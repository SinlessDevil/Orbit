// One item in the grid: a still frame that plays under the pointer (or while
// visible, in "always" mode), its badges, name and a short line.
import { memo, useEffect, useRef, useState, type RefObject } from "react";
import { FolderSearch, Play } from "lucide-react";
import type { ListedResourceItem } from "../contracts";
import type { PlayMode } from "../presentation/useResources";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import { localeFor } from "../../../shared/i18n";

/** True while the element is on screen; only watched when `watch`. */
function useInView(ref: RefObject<Element | null>, watch: boolean) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!watch || !ref.current) return setSeen(false);
    const observer = new IntersectionObserver(([e]) =>
      setSeen(e.isIntersecting),
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [watch]);
  return seen;
}

export function secondsText(value: number, language: "ru" | "en") {
  return (
    new Intl.NumberFormat(localeFor(language), {
      maximumFractionDigits: 1,
    }).format(value) + (language === "en" ? " s" : " с")
  );
}

/** A picture of the grid: fetched when near the screen, decoded off the
 *  main thread, so a catalog of hundreds of items opens at once. */
function Still({ src }: { src: string }) {
  return (
    <img src={src} alt="" draggable={false} loading="lazy" decoding="async" />
  );
}

/** The picture of an item: playing preview, still poster or a stand-in. */
export function ResourceThumb({
  item,
  playing,
}: {
  item: ListedResourceItem;
  playing: boolean;
}) {
  const t = useTranslator();
  const { preview, poster } = item;
  if (playing && preview)
    return preview.kind === "video" ? (
      <video src={preview.url} autoPlay muted loop playsInline />
    ) : (
      <Still src={preview.url} />
    );
  if (poster) return <Still src={poster} />;
  if (preview)
    return preview.kind === "video" ? (
      <video src={preview.url} muted playsInline preload="metadata" />
    ) : (
      <Still src={preview.url} />
    );
  return (
    <div className="resource-no-preview">
      <FolderSearch size={30} />
      {t("Нет превью")}
    </div>
  );
}

export function ResourceBadges({ item }: { item: ListedResourceItem }) {
  const t = useTranslator();
  return (
    <div className="resource-badges">
      {item.pipeline && <span className="resource-badge">{item.pipeline}</span>}
      {item.loop && <span className="resource-badge is-loop">{t("луп")}</span>}
      {item.variants.length > 0 && (
        <span className="resource-badge is-variants">
          {t("{0} вар.", { "0": item.variants.length })}
        </span>
      )}
      {item.movesByScript && (
        <span className="resource-badge is-script">{t("скрипт")}</span>
      )}
    </div>
  );
}

/** Drawn again only when its item, selection or play mode changes. */
export const ResourceTile = memo(function ResourceTile({
  item,
  selected,
  playMode,
  onOpen,
}: {
  item: ListedResourceItem;
  selected: boolean;
  playMode: PlayMode;
  onOpen: (item: ListedResourceItem) => void;
}) {
  const language = useLanguage();
  const ref = useRef<HTMLButtonElement>(null);
  const [hover, setHover] = useState(false);
  const visible = useInView(ref, playMode === "always");
  const playing = playMode === "always" ? visible : hover;
  const line = [
    item.duration !== undefined ? secondsText(item.duration, language) : "",
    item.tags.slice(0, 2).join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <button
      type="button"
      ref={ref}
      className={"resource-tile" + (selected ? " is-selected" : "")}
      aria-pressed={selected}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      onClick={() => onOpen(item)}
    >
      <div className="resource-thumb">
        <ResourceThumb item={item} playing={playing} />
        <ResourceBadges item={item} />
        {item.preview && !playing && (
          <span className="resource-play" aria-hidden="true">
            <Play size={12} />
          </span>
        )}
      </div>
      <div className="resource-meta">
        <span className="resource-name" title={item.name}>
          {item.name}
        </span>
        {line && <span className="resource-line">{line}</span>}
      </div>
    </button>
  );
});
