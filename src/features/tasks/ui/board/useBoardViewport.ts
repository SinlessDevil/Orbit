import { useLayoutEffect, useRef } from "react";

const positions = new Map<string, { left: number; top: number }>();
/** Per-board view context and background panning; no writes to task data. */
export function useBoardViewport(boardId: string) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const old = positions.get(boardId);
    el.scrollLeft = old?.left || 0;
    el.scrollTop = old?.top || 0;
    const remember = () =>
      positions.set(boardId, { left: el.scrollLeft, top: el.scrollTop });
    let origin: { x: number; left: number } | null = null;
    const down = (e: PointerEvent) => {
      if (e.target === el && e.button === 0) {
        origin = { x: e.clientX, left: el.scrollLeft };
        el.setPointerCapture(e.pointerId);
      }
    };
    const move = (e: PointerEvent) => {
      if (origin) el.scrollLeft = origin.left + origin.x - e.clientX;
    };
    const end = () => {
      origin = null;
    };
    const wheel = (e: WheelEvent) => {
      if (e.shiftKey && !e.deltaX) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener("scroll", remember);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      remember();
      el.removeEventListener("scroll", remember);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      el.removeEventListener("wheel", wheel);
    };
  }, [boardId]);
  return ref;
}
