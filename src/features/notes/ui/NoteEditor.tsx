// Note editor dialog: title, rich text, labels, color, files and lifecycle
// actions. Text edits are local drafts saved by the ViewModel after a pause;
// a note in the trash opens read-only with Restore.
import { useState } from "react";
import {
  Archive,
  ArchiveRestore,
  NotebookPen,
  Paperclip,
  Pin,
  PinOff,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import type { Note } from "../contracts";
import { useNotesModel } from "../presentation/NotesProvider";
import { labelsOf } from "../presentation/noteSelectors";
import { noteState } from "../domain/rules";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import { formatTimestamp } from "../../../platform/localization/format";
import { RichTextEditor } from "../../../platform/editor/ui/RichTextEditor";
import { useDialogLayer } from "../../../app/presentation/useDialogLayer";
import { useMotionClose } from "../../../app/presentation/useMotionClose";
import {
  NoteAttachments,
  NoteColorPicker,
  NoteLabelPicker,
} from "./NoteEditorSections";

export function NoteEditor({ note }: { note: Note }) {
  const vm = useNotesModel(),
    t = useTranslator(),
    language = useLanguage(),
    state = noteState(note),
    readOnly = state === "trashed",
    [title, setTitle] = useState(note.title);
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
          "note-dialog note-color-" +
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
        <header className="card-dialog-header note-dialog-header">
          <div className="card-breadcrumb">
            <NotebookPen size={15} />
            <span>{t("Заметки")}</span>
            {state !== "active" && (
              <span className="chip">
                {state === "archived" ? t("В архиве") : t("В корзине")}
              </span>
            )}
          </div>
          <div className="note-dialog-tools">
            {!readOnly && (
              <>
                {state === "active" && (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={note.pinned ? t("Открепить") : t("Закрепить")}
                    aria-pressed={note.pinned}
                    title={note.pinned ? t("Открепить") : t("Закрепить")}
                    onClick={() => vm.actions.togglePin(note.id, !note.pinned)}
                  >
                    {note.pinned ? <PinOff size={16} /> : <Pin size={16} />}
                  </button>
                )}
                <NoteColorPicker note={note} />
                <NoteLabelPicker note={note} />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t("Добавить вложения")}
                  title={t("Добавить вложения")}
                  onClick={() => vm.actions.addFiles(note.id)}
                >
                  <Paperclip size={16} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={
                    state === "archived" ? t("Вернуть из архива") : t("В архив")
                  }
                  title={
                    state === "archived" ? t("Вернуть из архива") : t("В архив")
                  }
                  onClick={() =>
                    vm.actions.archive(note.id, state !== "archived")
                  }
                >
                  {state === "archived" ? (
                    <ArchiveRestore size={16} />
                  ) : (
                    <Archive size={16} />
                  )}
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t("В корзину")}
                  title={t("В корзину")}
                  onClick={() => void vm.actions.trash(note.id)}
                >
                  <Trash2 size={16} />
                </button>
              </>
            )}
            <button
              type="button"
              className="icon-button"
              aria-label={t("Закрыть заметку")}
              onClick={motion.close}
            >
              <X size={18} />
            </button>
          </div>
        </header>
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
            <RichTextEditor
              sessionKey={note.id}
              document={note.document}
              language={language}
              label={t("Текст заметки")}
              onChange={(document) =>
                vm.actions.editDocument(note.id, document)
              }
              onRequestLink={vm.actions.requestLink}
              onOpenLink={vm.actions.openExternal}
            />
          )}
          {labelsOf(note, vm.data.labels).length > 0 && (
            <div className="note-card-meta note-dialog-labels">
              {labelsOf(note, vm.data.labels).map((l) => (
                <span className={"note-chip note-tint-" + l.color} key={l.id}>
                  {l.name}
                </span>
              ))}
            </div>
          )}
          <NoteAttachments note={note} readOnly={readOnly} />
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
