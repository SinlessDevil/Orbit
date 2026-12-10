// The grid of a catalog, grouped by pack, drawing only the rows near the
// screen: thousands of items keep a few dozen tiles (and their pictures) in
// the page. Rows are laid out by gridLayout; this view measures the width,
// follows the scrolling section and places the rows it draws.
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { ListedResourceItem } from "../contracts";
import { gridLayout, rowsInView } from "../presentation/gridLayout";
import type { PlayMode, TileSize } from "../presentation/useResources";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { ResourceTile } from "./ResourceTile";

const TILE: Record<TileSize, number> = { s: 150, m: 190, l: 250 };
const GAP = 14;
const HEAD = 42;
/** Caption under the square picture; the same value sizes it in CSS. */
const META = 58;
/** Extra height drawn above and below the screen, in screens. */
const BUFFER = 1;

export function ResourceGrid({
  groups,
  tileSize,
  playMode,
  openId,
  onOpen,
}: {
  groups: { pack: string; items: ListedResourceItem[] }[];
  tileSize: TileSize;
  playMode: PlayMode;
  openId: string | null;
  onOpen: (item: ListedResourceItem) => void;
}) {
  const t = useTranslator();
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [band, setBand] = useState<[number, number]>([0, 900]);

  const layout = useMemo(
    () =>
      gridLayout(groups, {
        width,
        minTile: TILE[tileSize],
        gap: GAP,
        head: HEAD,
        meta: META,
      }),
    [groups, width, tileSize],
  );

  // Width of the grid and the visible band of the scrolling section.
  useEffect(() => {
    const el = ref.current;
    const scroller = el?.closest(".resources-scroll");
    if (!el || !scroller) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const view = scroller.getBoundingClientRect();
      const top = view.top - el.getBoundingClientRect().top;
      const extra = view.height * BUFFER;
      setBand((old) => {
        const next: [number, number] = [top - extra, top + view.height + extra];
        // Small moves inside the drawn band change nothing.
        return Math.abs(old[0] - next[0]) < view.height / 4 &&
          Math.abs(old[1] - next[1]) < view.height / 4
          ? old
          : next;
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const size = new ResizeObserver(() => {
      setWidth(el.clientWidth);
      schedule();
    });
    size.observe(el);
    size.observe(scroller);
    scroller.addEventListener("scroll", schedule, { passive: true });
    setWidth(el.clientWidth);
    update();
    return () => {
      size.disconnect();
      scroller.removeEventListener("scroll", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const [first, last] = rowsInView(layout.rows, band[0], band[1]);
  const shown = last >= first ? layout.rows.slice(first, last + 1) : [];
  return (
    <div
      ref={ref}
      className="resource-virtual"
      style={
        {
          height: layout.height,
          "--resource-meta": META + "px",
        } as CSSProperties
      }
    >
      {width > 0 &&
        shown.map((row) =>
          row.kind === "head" ? (
            <h2
              key={row.key}
              className="resource-pack-head"
              style={{ top: row.top, height: row.height }}
            >
              {row.pack || t("Без пака")} <span>{row.count}</span>
            </h2>
          ) : (
            <div
              key={row.key}
              className="resource-grid"
              style={{
                top: row.top,
                height: row.height,
                gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))`,
              }}
            >
              {row.items.map((item) => (
                <ResourceTile
                  key={item.id}
                  item={item}
                  selected={openId === item.id}
                  playMode={playMode}
                  onOpen={onOpen}
                />
              ))}
            </div>
          ),
        )}
    </div>
  );
}
