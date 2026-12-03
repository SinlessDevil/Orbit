// Suggestion list for links: typing [[ in a note opens matching notes, task
// cards and world stars under the cursor. Arrows choose, Enter or Tab
// inserts, Escape closes. The list reads the live editor; it never edits
// note data except through the editor itself.
import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { CheckSquare, FileText, Sparkle } from "lucide-react";
import type { LinkKind } from "../domain/document";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";

export interface LinkCandidate {
  kind: LinkKind;
  id: string;
  title: string;
  context: string;
}
const ICONS = { note: FileText, card: CheckSquare, star: Sparkle } as const;
const TRIGGER = /\[\[([^[\]\n]{0,60})$/;

/** The [[query before the cursor, if the cursor is right after one. */
function currentMatch(editor: Editor) {
  const { $from, empty } = editor.state.selection;
  if (!empty || !$from.parent.isTextblock) return null;
  const before = $from.parent.textBetween(
    Math.max(0, $from.parentOffset - 80),
    $from.parentOffset,
    undefined,
    "￼",
  );
  const m = TRIGGER.exec(before);
  return m
    ? { query: m[1], from: $from.pos - m[0].length, to: $from.pos }
    : null;
}

export function NoteLinkSuggest({
  editor,
  search,
}: {
  editor: Editor;
  search: (query: string) => LinkCandidate[];
}) {
  const t = useTranslator();
  const [index, setIndex] = useState(0),
    [dismissed, setDismissed] = useState<number | null>(null);
  const match = currentMatch(editor),
    items = match ? search(match.query) : [],
    open = !!match && dismissed !== match.from;
  const insert = (c: LinkCandidate) => {
    if (!match) return;
    editor
      .chain()
      .focus()
      .insertContentAt({ from: match.from, to: match.to }, [
        {
          type: "noteLink",
          attrs: { kind: c.kind, id: c.id, title: c.title.slice(0, 200) },
        },
        { type: "text", text: " " },
      ])
      .run();
  };
  useEffect(() => setIndex(0), [match?.query]);
  useEffect(() => {
    if (!open) return;
    // Window capture runs before the dialog's own Escape handler.
    const key = (e: KeyboardEvent) => {
      if (!editor.view.dom.contains(e.target as Node)) return;
      const stop = () => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };
      if (e.key === "Escape") {
        stop();
        setDismissed(match!.from);
      } else if (!items.length) return;
      else if (e.key === "ArrowDown") {
        stop();
        setIndex((i) => (i + 1) % items.length);
      } else if (e.key === "ArrowUp") {
        stop();
        setIndex((i) => (i - 1 + items.length) % items.length);
      } else if (e.key === "Enter" || e.key === "Tab") {
        stop();
        insert(items[Math.min(index, items.length - 1)]);
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  if (!open || !match) return null;
  const host = editor.view.dom.closest(".rich-editor")?.getBoundingClientRect(),
    at = editor.view.coordsAtPos(match.from);
  return (
    <div
      className="note-link-suggest"
      role="listbox"
      aria-label={t("Ссылка на заметку, задачу или звезду")}
      style={{
        left: at.left - (host?.left ?? 0),
        top: at.bottom - (host?.top ?? 0) + 6,
      }}
    >
      {items.length === 0 ? (
        <div className="note-link-empty">{t("Ничего не найдено")}</div>
      ) : (
        items.map((c, i) => {
          const Icon = ICONS[c.kind];
          return (
            <button
              type="button"
              role="option"
              aria-selected={i === index}
              key={c.kind + c.id}
              onMouseDown={(e) => {
                e.preventDefault();
                insert(c);
              }}
              onMouseEnter={() => setIndex(i)}
            >
              <Icon size={14} />
              <span>{c.title}</span>
              <small>{c.context}</small>
            </button>
          );
        })
      )}
    </div>
  );
}
