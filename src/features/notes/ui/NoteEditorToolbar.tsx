// Header of the note editor: where the note is (notes, template, archive,
// trash) and its actions. For a template: create a note from it or delete it.
import {
  Archive,
  ArchiveRestore,
  FilePlus2,
  History,
  LayoutTemplate,
  NotebookPen,
  Paperclip,
  Pin,
  PinOff,
  Trash2,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Note } from "../contracts";
import { useNotesModel } from "../presentation/NotesProvider";
import { noteState } from "../domain/rules";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { NoteColorPicker, NoteLabelPicker } from "./NoteEditorSections";

function Tool({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function NoteEditorToolbar({
  note,
  historyOpen,
  onHistory,
  onClose,
}: {
  note: Note;
  historyOpen: boolean;
  onHistory: () => void;
  onClose: () => void;
}) {
  const vm = useNotesModel(),
    t = useTranslator(),
    state = noteState(note),
    a = vm.actions;
  const editable = state !== "trashed";
  return (
    <header className="note-dialog-header">
      <div className="note-breadcrumb">
        <NotebookPen size={15} />
        <span>{t("Заметки")}</span>
        {note.isTemplate ? (
          <span className="chip">{t("Шаблон")}</span>
        ) : (
          state !== "active" && (
            <span className="chip">
              {state === "archived" ? t("В архиве") : t("В корзине")}
            </span>
          )
        )}
      </div>
      <div className="note-dialog-tools">
        {editable && (
          <>
            {state === "active" && !note.isTemplate && (
              <Tool
                label={note.pinned ? t("Открепить") : t("Закрепить")}
                pressed={note.pinned}
                onClick={() => a.togglePin(note.id, !note.pinned)}
              >
                {note.pinned ? <PinOff size={16} /> : <Pin size={16} />}
              </Tool>
            )}
            <NoteColorPicker note={note} />
            <NoteLabelPicker note={note} />
            <Tool
              label={t("Добавить вложения")}
              onClick={() => a.addFiles(note.id)}
            >
              <Paperclip size={16} />
            </Tool>
            <Tool
              label={t("История версий")}
              pressed={historyOpen}
              onClick={onHistory}
            >
              <History size={16} />
            </Tool>
            {note.isTemplate ? (
              <>
                <Tool
                  label={t("Создать заметку из шаблона")}
                  onClick={() => void a.createFromTemplate(note.id)}
                >
                  <FilePlus2 size={16} />
                </Tool>
                <Tool
                  label={t("Удалить шаблон")}
                  onClick={() => void a.deleteTemplate(note.id)}
                >
                  <Trash2 size={16} />
                </Tool>
              </>
            ) : (
              <>
                <Tool
                  label={t("Сохранить как шаблон")}
                  onClick={() => void a.saveAsTemplate(note.id)}
                >
                  <LayoutTemplate size={16} />
                </Tool>
                <Tool
                  label={
                    state === "archived" ? t("Вернуть из архива") : t("В архив")
                  }
                  onClick={() => a.archive(note.id, state !== "archived")}
                >
                  {state === "archived" ? (
                    <ArchiveRestore size={16} />
                  ) : (
                    <Archive size={16} />
                  )}
                </Tool>
                <Tool
                  label={t("В корзину")}
                  onClick={() => void a.trash(note.id)}
                >
                  <Trash2 size={16} />
                </Tool>
              </>
            )}
          </>
        )}
        <Tool label={t("Закрыть заметку")} onClick={onClose}>
          <X size={18} />
        </Tool>
      </div>
    </header>
  );
}
