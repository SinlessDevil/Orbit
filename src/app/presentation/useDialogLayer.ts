import { useLayoutEffect, useRef } from "react";

const focusable =
  'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), iframe, summary, [tabindex="0"], [contenteditable="true"]';
let sequence = 0;

/** Dialog ownership, keyboard dismissal and focus restoration, including portalled popovers. */
export function useDialogLayer(onClose: () => void) {
  const ref = useRef<HTMLElement>(null);
  const opener = useRef(document.activeElement as HTMLElement | null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const previous = opener.current;
    const id = `dialog-${++sequence}`;
    node.dataset.dialogLayer = id;
    node.tabIndex = -1;
    const isTop = () =>
      [...document.querySelectorAll<HTMLElement>("[data-dialog-layer]")].at(
        -1,
      ) === node;
    const ownedPopovers = () => [
      ...document.querySelectorAll<HTMLElement>(`[data-layer-owner="${id}"]`),
    ];
    const contains = (target: Node) =>
      node.contains(target) || ownedPopovers().some((p) => p.contains(target));
    const controls = () =>
      [
        ...new Set(
          [node, ...ownedPopovers()].flatMap((p) => [
            ...p.querySelectorAll<HTMLElement>(focusable),
          ]),
        ),
      ].filter(
        (el) => el.getClientRects().length > 0 && !el.closest("[inert]"),
      );
    const focus = () => (controls()[0] || node).focus({ preventScroll: true });
    // Opening focuses the dialog itself, not its first control: no focus ring
    // on a random field after a mouse click; Tab still starts at the first control.
    const frame = requestAnimationFrame(() => {
      if (isTop() && !contains(document.activeElement!))
        node.focus({ preventScroll: true });
    });
    const key = (event: KeyboardEvent) => {
      if (!isTop() || event.defaultPrevented || event.isComposing) return;
      if (event.key === "Escape") {
        // A popover owns the first Escape; its handler restores its own trigger.
        if (ownedPopovers().length) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        close.current();
      }
      if (event.key === "Tab") {
        const items = controls();
        const index = items.indexOf(document.activeElement as HTMLElement);
        if (
          !items.length ||
          (event.shiftKey
            ? index <= 0
            : index < 0 || index === items.length - 1)
        ) {
          event.preventDefault();
          (event.shiftKey ? items.at(-1) : items[0])?.focus();
        }
      }
    };
    const guard = (event: FocusEvent) => {
      if (isTop() && event.target instanceof Node && !contains(event.target))
        focus();
    };
    document.addEventListener("keydown", key, true);
    document.addEventListener("focusin", guard);
    return () => {
      cancelAnimationFrame(frame);
      delete node.dataset.dialogLayer;
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("focusin", guard);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
      else
        document
          .querySelector<HTMLElement>(
            ".board-canvas .task-card, .column-name, .add-column",
          )
          ?.focus({ preventScroll: true });
    };
  }, []);
  return ref;
}
