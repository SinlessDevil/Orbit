// Pure layout of the Resources grid: pack headings and rows of tiles stacked
// one under another, with their tops and heights, so the view draws only the
// rows near the screen. A catalog of thousands of items then keeps a few dozen
// tiles in the page instead of all of them.
import type { ListedResourceItem } from "../contracts";

export interface GridMetrics {
  /** Width the grid may use, in px. */
  width: number;
  /** Smallest tile width (the tile size setting), in px. */
  minTile: number;
  /** Space between tiles and between rows, in px. */
  gap: number;
  /** Height of a pack heading with its spacing, in px. */
  head: number;
  /** Height of a tile's caption under its square picture, in px. */
  meta: number;
}

export type GridRow =
  | {
      kind: "head";
      key: string;
      top: number;
      height: number;
      pack: string;
      count: number;
    }
  | {
      kind: "tiles";
      key: string;
      top: number;
      height: number;
      items: ListedResourceItem[];
    };

export interface GridLayout {
  rows: GridRow[];
  height: number;
  columns: number;
  tileHeight: number;
}

/** Columns that fit like CSS `repeat(auto-fill, minmax(minTile, 1fr))`. */
export function gridColumns(width: number, minTile: number, gap: number) {
  return Math.max(1, Math.floor((width + gap) / (minTile + gap)));
}

export function gridLayout(
  groups: readonly { pack: string; items: readonly ListedResourceItem[] }[],
  m: GridMetrics,
): GridLayout {
  const columns = gridColumns(m.width, m.minTile, m.gap);
  const tileWidth = Math.max(0, (m.width - m.gap * (columns - 1)) / columns);
  const tileHeight = Math.round(tileWidth + m.meta);
  const rows: GridRow[] = [];
  let top = 0;
  for (const g of groups) {
    rows.push({
      kind: "head",
      key: "h:" + g.pack,
      top,
      height: m.head,
      pack: g.pack,
      count: g.items.length,
    });
    top += m.head;
    for (let i = 0; i < g.items.length; i += columns) {
      rows.push({
        kind: "tiles",
        key: "r:" + g.pack + ":" + i / columns,
        top,
        height: tileHeight,
        items: g.items.slice(i, i + columns),
      });
      top += tileHeight + m.gap;
    }
  }
  return { rows, height: top, columns, tileHeight };
}

/**
 * Indexes [first, last] of the rows that touch the band from `from` to `to`
 * (px from the grid's top), found by halving; [0, -1] when none.
 */
export function rowsInView(
  rows: readonly GridRow[],
  from: number,
  to: number,
): [number, number] {
  if (!rows.length || to < 0) return [0, -1];
  let lo = 0,
    hi = rows.length - 1;
  // The first row whose bottom is below `from`.
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].top + rows[mid].height < from) lo = mid + 1;
    else hi = mid;
  }
  let last = lo;
  while (last + 1 < rows.length && rows[last + 1].top <= to) last++;
  return rows[lo].top > to ? [0, -1] : [lo, last];
}
