import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Anchored, viewport-constrained menu; keeps the native details/summary trigger. */
export function Popover({
  label,
  children,
  className = "",
  panelClassName = "",
  ariaLabel,
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
  panelClassName?: string;
  ariaLabel?: string;
}) {
  const trigger = useRef<HTMLDetailsElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const close = (restore = false) => {
    if (trigger.current) trigger.current.open = false;
    setOpen(false);
    if (restore) trigger.current?.querySelector("summary")?.focus();
  };
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = trigger.current?.getBoundingClientRect();
      const popup = panel.current;
      if (!anchor || !popup) return;
      const rect = popup.getBoundingClientRect();
      setPosition({
        left: Math.max(
          8,
          Math.min(anchor.right - rect.width, innerWidth - rect.width - 8),
        ),
        top:
          anchor.bottom + rect.height + 8 < innerHeight
            ? anchor.bottom + 6
            : Math.max(8, anchor.top - rect.height - 6),
      });
    };
    place();
    const observer = new ResizeObserver(place);
    if (panel.current) observer.observe(panel.current);
    const outside = (e: PointerEvent) => {
      if (
        !trigger.current?.contains(e.target as Node) &&
        !panel.current?.contains(e.target as Node) &&
        !(e.target as Element).closest(".prompt-layer")
      )
        close();
    };
    const key = (e: KeyboardEvent) => {
      const top = [
        ...document.querySelectorAll<HTMLElement>("[data-dialog-layer]"),
      ].at(-1);
      if (top && !top.contains(trigger.current)) return;
      if (e.key === "Escape" && !document.querySelector(".prompt-layer")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        close(true);
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key, true);
    window.addEventListener("resize", place);
    document.addEventListener("scroll", place, true);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", place, true);
    };
  }, [open]);
  const owner = trigger.current?.closest<HTMLElement>("[data-dialog-layer]")
    ?.dataset.dialogLayer;
  return (
    <details
      ref={trigger}
      className={`popover ${className}`}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary aria-label={ariaLabel} aria-expanded={open}>
        {label}
      </summary>
      {open &&
        createPortal(
          <div
            ref={panel}
            data-popover-layer
            data-layer-owner={owner}
            className={`popover-panel ${panelClassName}`}
            style={{
              position: "fixed",
              right: "auto",
              bottom: "auto",
              ...position,
            }}
            onClick={(e) => {
              if (
                (e.target as Element).closest("button") &&
                panelClassName !== "label-panel"
              )
                close();
            }}
          >
            {children}
          </div>,
          trigger.current?.closest('[role="dialog"]') || document.body,
        )}
    </details>
  );
}
