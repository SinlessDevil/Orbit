import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export type SelectOption = { value: string; label: string };

/** Select-only combobox. Focus stays on the trigger while the list is explored. */
export function Select({
  label,
  value,
  options,
  onChange,
  busy = false,
}: {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  busy?: boolean;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const search = useRef({ text: "", time: 0 });
  const selected = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const close = () => setOpen(false);
  const position = useSelectPopup(open, trigger, popup, close);
  const show = (index = selected) => {
    search.current = { text: "", time: 0 };
    setActive(index);
    setOpen(true);
  };
  const choose = (index: number) => {
    close();
    const option = options[index];
    if (option && option.value !== value && !busy) onChange(option.value);
  };
  useLayoutEffect(() => {
    if (open)
      popup.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);
  const owner = trigger.current?.closest<HTMLElement>("[data-dialog-layer]");
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="orbit-select"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        aria-busy={busy}
        aria-disabled={busy}
        onClick={() => {
          if (!busy) open ? close() : show();
        }}
        onKeyDown={(e) => {
          if (busy || e.nativeEvent.isComposing || e.ctrlKey || e.metaKey)
            return;
          let next: number | undefined;
          if (e.key === "ArrowDown")
            next = open ? Math.min(options.length - 1, active + 1) : selected;
          else if (e.key === "ArrowUp") {
            if (open && e.altKey) choose(active);
            else next = open ? Math.max(0, active - 1) : selected;
          } else if (e.key === "Home") next = 0;
          else if (e.key === "End") next = options.length - 1;
          else if (open && e.key === "PageDown")
            next = Math.min(options.length - 1, active + 10);
          else if (open && e.key === "PageUp") next = Math.max(0, active - 10);
          else if (e.key === "Enter" || e.key === " ")
            open ? choose(active) : show();
          else if (open && e.key === "Escape") close();
          else if (e.key === "Tab") {
            if (open) choose(active);
            return; // Keep the browser's normal focus traversal.
          } else if (e.key.length === 1 && !e.altKey) {
            const now = Date.now();
            const text =
              (now - search.current.time < 600 ? search.current.text : "") +
              e.key.toLocaleLowerCase();
            search.current = { text, time: now };
            const query = [...text].every((c) => c === text[0])
              ? text[0]
              : text;
            const start =
              query.length === 1 ? (open ? active : selected) + 1 : 0;
            for (let n = 0; n < options.length; n++) {
              const index = (start + n) % options.length;
              if (options[index].label.toLocaleLowerCase().startsWith(query)) {
                next = index;
                break;
              }
            }
          } else return;
          e.preventDefault();
          e.stopPropagation();
          if (next !== undefined) {
            setActive(next);
            setOpen(true);
          }
        }}
      >
        <span>{options[selected]?.label}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={popup}
            id={id}
            role="listbox"
            aria-label={label}
            className="orbit-select-popup"
            data-popover-layer
            data-layer-owner={owner?.dataset.dialogLayer}
            style={position}
            onPointerDown={(e) => e.preventDefault()}
          >
            {options.map((option, index) => (
              <div
                key={option.value}
                id={`${id}-${index}`}
                role="option"
                aria-selected={option.value === value}
                className={
                  index === active ? "select-option active" : "select-option"
                }
                onPointerMove={() => setActive(index)}
                onClick={() => choose(index)}
              >
                <span>{option.label}</span>
                {option.value === value && (
                  <Check size={15} aria-hidden="true" />
                )}
              </div>
            ))}
          </div>,
          owner || document.body,
        )}
    </>
  );
}

/** Keep the list inside the viewport and in its containing dialog's focus layer. */
function useSelectPopup(
  open: boolean,
  trigger: React.RefObject<HTMLButtonElement | null>,
  popup: React.RefObject<HTMLDivElement | null>,
  close: () => void,
) {
  const [position, setPosition] = useState({
    left: 8,
    top: 8,
    minWidth: 0,
    maxHeight: 280,
  });
  const dismiss = useRef(close);
  dismiss.current = close;
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = trigger.current?.getBoundingClientRect(),
        panel = popup.current;
      if (!anchor || !panel) return;
      const below = innerHeight - anchor.bottom - 14,
        above = anchor.top - 14;
      const down = below >= Math.min(panel.scrollHeight, 280) || below >= above;
      const maxHeight = Math.max(32, Math.min(280, down ? below : above));
      setPosition({
        left: Math.max(
          8,
          Math.min(
            anchor.left,
            innerWidth - Math.max(anchor.width, panel.offsetWidth) - 8,
          ),
        ),
        top: down
          ? anchor.bottom + 6
          : Math.max(
              8,
              anchor.top - Math.min(panel.scrollHeight, maxHeight) - 6,
            ),
        minWidth: Math.min(anchor.width, innerWidth - 16),
        maxHeight,
      });
    };
    const outside = (e: Event) => {
      if (
        e.target instanceof Node &&
        !trigger.current?.contains(e.target) &&
        !popup.current?.contains(e.target)
      )
        dismiss.current();
    };
    place();
    const observer = new ResizeObserver(place);
    if (trigger.current) observer.observe(trigger.current);
    if (popup.current) observer.observe(popup.current);
    window.addEventListener("resize", place);
    document.addEventListener("scroll", place, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", place, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  return position;
}
