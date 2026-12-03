// Controller of the left column's width: the saved width from the settings,
// a local width while the user drags or presses arrow keys (View state), and
// one settings.update command when the drag ends. The column shows the local
// width until the command settles, then follows the settings again.
import { useCallback, useRef, useState } from "react";
import { SIDEBAR_WIDTH } from "../features/tasks/contracts";

const STEP = 16;
export const clampSidebarWidth = (width: number) =>
  Math.round(Math.min(SIDEBAR_WIDTH.max, Math.max(SIDEBAR_WIDTH.min, width)));

export function useSidebarWidth(
  saved: number,
  commit: (width: number) => Promise<unknown>,
) {
  const [local, setLocal] = useState<number | null>(null),
    start = useRef<{ x: number; width: number } | null>(null);
  const width = local ?? saved;
  const save = useCallback(
    (next: number) => {
      const value = clampSidebarWidth(next);
      setLocal(value);
      if (value === saved) return setLocal(null);
      void commit(value).finally(() => setLocal(null));
    },
    [commit, saved],
  );
  return {
    width,
    handle: {
      role: "separator" as const,
      "aria-orientation": "vertical" as const,
      "aria-valuemin": SIDEBAR_WIDTH.min,
      "aria-valuemax": SIDEBAR_WIDTH.max,
      "aria-valuenow": width,
      tabIndex: 0,
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, width };
      },
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        if (!start.current) return;
        setLocal(
          clampSidebarWidth(start.current.width + e.clientX - start.current.x),
        );
      },
      onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
        if (!start.current) return;
        const from = start.current;
        start.current = null;
        save(from.width + e.clientX - from.x);
      },
      onPointerCancel: () => {
        start.current = null;
        setLocal(null);
      },
      onDoubleClick: () => save(SIDEBAR_WIDTH.default),
      onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
        const next =
          e.key === "ArrowLeft"
            ? width - STEP
            : e.key === "ArrowRight"
              ? width + STEP
              : e.key === "Home"
                ? SIDEBAR_WIDTH.min
                : e.key === "End"
                  ? SIDEBAR_WIDTH.max
                  : null;
        if (next === null) return;
        e.preventDefault();
        save(next);
      },
    },
  };
}
