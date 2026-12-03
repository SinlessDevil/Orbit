import { useEffect, useRef, useState } from "react";

/**
 * Short, cancellable-on-unmount exit; no animation queue or idle frame loop.
 * `canClose` is asked before the exit starts, so a refused close never leaves
 * the layer half-closed; if the owner keeps the layer open after the exit
 * anyway, it returns to its normal state and can be closed again.
 */
export function useMotionClose(finish: () => void, canClose?: () => boolean) {
  const [exiting, setExiting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = useRef({ finish, canClose });
  current.current = { finish, canClose };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return {
    exiting,
    close: () => {
      if (timer.current || current.current.canClose?.() === false) return;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        current.current.finish();
        return;
      }
      setExiting(true);
      timer.current = setTimeout(() => {
        timer.current = null;
        current.current.finish();
        setExiting(false);
      }, 100);
    },
  };
}
