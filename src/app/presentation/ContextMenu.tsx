// Right-click menu of a list item (a board, a world): opens at the pointer,
// or under the item when opened from the keyboard (the Menu key,
// Shift+F10); closes on choosing, a click elsewhere, Escape, scroll or
// resize. The items come from the section's controller.
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { createPortal } from "react-dom";

export interface ContextMenuItem {
  label: string;
  onSelect: () => void;
}
interface MenuState {
  x: number;
  y: number;
  items: ContextMenuItem[];
  label: string;
}

export function useContextMenu() {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const close = useCallback(() => setMenu(null), []);
  return {
    /** For onContextMenu: shows these items at the pointer. */
    open(
      event: ReactMouseEvent<HTMLElement>,
      label: string,
      items: ContextMenuItem[],
    ) {
      event.preventDefault();
      const keyboard = event.clientX === 0 && event.clientY === 0;
      const rect = event.currentTarget.getBoundingClientRect();
      setMenu({
        x: keyboard ? rect.left + 12 : event.clientX,
        y: keyboard ? rect.bottom : event.clientY,
        items,
        label,
      });
    },
    element: menu && <ContextMenu {...menu} onClose={close} />,
  };
}

function ContextMenu({
  x,
  y,
  items,
  label,
  onClose,
}: MenuState & { onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });
  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    setPosition({
      left: Math.max(8, Math.min(x, innerWidth - rect.width - 8)),
      top: Math.max(8, Math.min(y, innerHeight - rect.height - 8)),
    });
    node.querySelector("button")?.focus();
    const outside = (e: PointerEvent) => {
      if (!node.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const buttons = [...node.querySelectorAll("button")];
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          (at + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) %
          buttons.length;
        buttons[next]?.focus();
      }
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", key, true);
    window.addEventListener("resize", onClose);
    document.addEventListener("scroll", onClose, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", onClose);
      document.removeEventListener("scroll", onClose, true);
    };
  }, [x, y, onClose]);
  return createPortal(
    <div
      ref={panel}
      role="menu"
      aria-label={label}
      className="popover-panel context-menu"
      style={{ position: "fixed", right: "auto", bottom: "auto", ...position }}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            item.onSelect();
          }}
        >
          {item.label}
        </button>
      ))}
    </div>,
    document.body,
  );
}
