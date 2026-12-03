// Note editor dialog: toolbar, title, rich text (checklists and links),
// labels, files, backlinks and the optional version history. Text edits are
// local drafts saved by the ViewModel after a pause; a note in the trash opens
// read-only with Restore.
import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { Note } from "../contracts";
import { useNotesModel } from "../presentation/NotesProvider";
import { labelsOf } from "../presentation/noteSelectors";
import { noteState } from "../domain/rules";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import { formatTimestamp } from "../../../platform/localization/format";
import { useDialogLayer } from "../../../app/presentation/useDialogLayer";
import { useMotionClose } from "../../../app/presentation/useMotionClose";
import { NoteAttachments } from "./NoteEditorSections";
import { NoteEditorToolbar } from "./NoteEditorToolbar";
import { NoteTextEditor } from "./NoteTextEditor";
import { NoteHistory } from "./NoteHistory";
import { NoteBacklinks } from "./NoteBacklinks";

export function NoteEditor({ note }: { note: Note }) {
  const vm = useNotesModel(),
    t = useTranslator(),
    language = useLanguage(),
    state = noteState(note),
    readOnly = state === "trashed",
    [title, setTitle] = useState(note.title),
    [historyOpen, setHistoryOpen] = useState(false),
    [revision, setRevision] = useState(0);
  // A restored version replaces the title too; follow the snapshot then.
  useEffect(() => {
    if (revision) setTitle(note.title);
  }, [revision]);
  const motion = useMotionClose(() => void vm.actions.close());
  const layer = useDialogLayer(motion.close);
  const files = (e: { dataTransfer: DataTransfer }) =>
    !readOnly && e.dataTransfer.types.includes("Files");
  return (
    <div
      className="modal-backdrop card-layer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) motion.close();
      }}
    >
      <section
        ref={layer}
        className={
          "note-dialog tint-" +
          note.color +
          (motion.exiting ? " layer-exiting" : "")
        }
        role="dialog"
        aria-modal="true"
        aria-label={t("Заметка")}
        onPaste={(e) => {
          if (
            !readOnly &&
            [...e.clipboardData.items].some((i) => i.type.startsWith("image/"))
          ) {
            e.preventDefault();
            vm.actions.pasteImage(note.id);
          }
        }}
        onDragOver={(e) => {
          if (files(e)) {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          }
        }}
        onDrop={(e) => {
          if (files(e) && e.dataTransfer.files.length) {
            e.preventDefault();
            vm.actions.dropFiles(note.id, Array.from(e.dataTransfer.files));
          }
        }}
      >
        <NoteEditorToolbar
          note={note}
          historyOpen={historyOpen}
          onHistory={() => setHistoryOpen((v) => !v)}
          onClose={motion.close}
        />
        {readOnly && (
          <div className="note-trash-banner">
            <span>
              {t("Заметка в корзине. Чтобы изменить её, сначала восстановите.")}
            </span>
            <button type="button" onClick={() => vm.actions.restore(note.id)}>
              <RotateCcw size={14} />
              {t("Восстановить")}
            </button>
            <button
              type="button"
              className="danger-text"
              onClick={() => void vm.actions.deleteForever(note.id)}
            >
              {t("Удалить навсегда")}
            </button>
          </div>
        )}
        <div className="note-dialog-main">
          <div className="note-dialog-body">
            <input
              className="note-title-input"
              aria-label={t("Название заметки")}
              placeholder={t("Название")}
              value={title}
              readOnly={readOnly}
              maxLength={200}
              onChange={(e) => {
                setTitle(e.target.value);
                vm.actions.editTitle(note.id, e.target.value);
              }}
            />
            {readOnly ? (
              <div className="note-readonly-text">
                {note.plainText || t("Пустая заметка")}
              </div>
            ) : (
              <NoteTextEditor note={note} revision={revision} />
            )}
            {labelsOf(note, vm.data.labels).length > 0 && (
              <div className="note-card-meta note-dialog-labels">
                {labelsOf(note, vm.data.labels).map((l) => (
                  <span className={"note-chip tint-" + l.color} key={l.id}>
                    {l.name}
                  </span>
                ))}
              </div>
            )}
            <NoteAttachments note={note} readOnly={readOnly} />
            <NoteBacklinks note={note} />
          </div>
          {historyOpen && (
            <NoteHistory
              note={note}
              onRestored={() => setRevision((r) => r + 1)}
            />
          )}
        </div>
        <footer className="note-dialog-footer">
          {t("Создана {created} · изменена {updated}", {
            created: formatTimestamp(note.createdAt, language),
            updated: formatTimestamp(note.updatedAt, language),
          })}
        </footer>
      </section>
    </div>
  );
}
