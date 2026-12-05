// How large the Welcome constellation is drawn for a window size. Measured at
// 1440 x 760 and up it is drawn 1:1; smaller windows scale it continuously
// (never in steps, so resizing moves it smoothly), by whichever side is
// shorter so it never flattens. The tiles, chips and their links fade out
// over a short range as they would reach the card (its half width is about
// 308px; the innermost chip edge is about 405px from the center at 1:1).
export const ORBIT_REFERENCE = { width: 1440, height: 760 } as const;
const MIN_SCALE = 0.5;
const DETAIL_HIDDEN = 0.77;
const DETAIL_SHOWN = 0.8;

export interface WelcomeOrbitLayout {
  /** Uniform scale of the whole scene around the screen center. */
  scale: number;
  /** Opacity of the tiles, chips and links, 0..1. */
  detail: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function welcomeOrbitLayout(
  width: number,
  height: number,
): WelcomeOrbitLayout {
  const scale = clamp(
    Math.min(width / ORBIT_REFERENCE.width, height / ORBIT_REFERENCE.height),
    MIN_SCALE,
    1,
  );
  const detail = clamp(
    (scale - DETAIL_HIDDEN) / (DETAIL_SHOWN - DETAIL_HIDDEN),
    0,
    1,
  );
  return {
    scale: Math.round(scale * 1000) / 1000,
    detail: Math.round(detail * 100) / 100,
  };
}
