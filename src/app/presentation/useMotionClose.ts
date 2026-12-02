import { useEffect, useRef, useState } from "react";

/** Short, cancellable-on-unmount exit; no animation queue or idle frame loop. */
export function useMotionClose(finish: () => void) {
  const [exiting, setExiting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = useRef(finish);
  current.current = finish;
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return {
    exiting,
    close: () => {
      if (timer.current) return;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        current.current();
        return;
      }
      setExiting(true);
      timer.current = setTimeout(() => current.current(), 100);
    },
  };
}
