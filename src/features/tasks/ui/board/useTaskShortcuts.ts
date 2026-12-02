import { useEffect } from "react";
import { useWorkspace } from "../../presentation/TasksContext";

/** Shortcuts never consume text editing, IME, dialogs or modified system keys. */
export function useTaskShortcuts(resetFilter: () => void) {
  const { act } = useWorkspace();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        document.querySelector(
          '[role="dialog"], [data-popover-layer], .drag-preview',
        )
      )
        return;
      if (
        (e.target as HTMLElement).closest(
          'input, textarea, select, [role="combobox"], [contenteditable="true"]',
        )
      )
        return;
      if (e.key.toLowerCase() === "f" || e.key === "/") {
        e.preventDefault();
        document
          .querySelector<HTMLInputElement>(".board-filterbar input")
          ?.focus();
        return;
      }
      if (e.key.toLowerCase() === "x") {
        resetFilter();
        return;
      }
      const cards = [
        ...document.querySelectorAll<HTMLElement>(".board-canvas .task-card"),
      ].filter((el) => el.getClientRects().length);
      const current = (e.target as HTMLElement).closest<HTMLElement>(
        "[data-card-id]",
      );
      const index = current ? cards.indexOf(current) : -1;
      if (["j", "k", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        cards[
          Math.max(
            0,
            Math.min(
              cards.length - 1,
              index + (["j", "ArrowDown"].includes(e.key) ? 1 : -1),
            ),
          )
        ]?.focus();
      }
      if (e.key.toLowerCase() === "e" || e.key.toLowerCase() === "t")
        current?.querySelector<HTMLButtonElement>(".card-quick-edit")?.click();
      if (e.key.toLowerCase() === "n")
        current
          ?.closest(".board-column")
          ?.querySelector<HTMLButtonElement>(".add-card")
          ?.click();
      if (e.key.toLowerCase() === "c" && current?.dataset.cardId)
        void act("card.update", { id: current.dataset.cardId, archived: true });
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [act, resetFilter]);
}
