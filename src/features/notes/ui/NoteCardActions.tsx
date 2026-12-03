// Quick actions on a note card, by state: pin, archive, trash for notes;
// restore and delete forever in the trash; new note and delete for templates.
import {
  Archive,
  ArchiveRestore,
  FilePlus2,
  Pin,
  PinOff,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Note } from "../contracts";
import { useNotesModel } from "../presentation/NotesProvider";
import { noteState } from "../domain/rules";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";

function Action({
  label,
  onClick,
  pressed,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  pressed?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={"icon-button" + (danger ? " danger" : "")}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={(e) => {
        // The card itself opens the note; an action must not.
        e.stopPropagation();
        onClick();
      }}
    >
      {children}
    </button>
  );
}

export function NoteCardActions({ note }: { note: Note }) {
  const vm = useNotesModel(),
    t = useTranslator(),
    a = vm.actions,
    state = noteState(note);
  if (note.isTemplate)
    return (
      <div className="note-card-actions">
        <Action
          label={t("Создать заметку из шаблона")}
          onClick={() => void a.createFromTemplate(note.id)}
        >
          <FilePlus2 size={15} />
        </Action>
        <Action
          label={t("Удалить шаблон")}
          onClick={() => void a.deleteTemplate(note.id)}
        >
          <Trash2 size={15} />
        </Action>
      </div>
    );
  if (state === "trashed")
    return (
      <div className="note-card-actions">
        <Action label={t("Восстановить")} onClick={() => a.restore(note.id)}>
          <RotateCcw size={15} />
        </Action>
        <Action
          label={t("Удалить навсегда")}
          danger
          onClick={() => void a.deleteForever(note.id)}
        >
          <X size={15} />
        </Action>
      </div>
    );
  return (
    <div className="note-card-actions">
      {state === "active" && (
        <Action
          label={note.pinned ? t("Открепить") : t("Закрепить")}
          pressed={note.pinned}
          onClick={() => a.togglePin(note.id, !note.pinned)}
        >
          {note.pinned ? <PinOff size={15} /> : <Pin size={15} />}
        </Action>
      )}
      <Action
        label={state === "archived" ? t("Вернуть из архива") : t("В архив")}
        onClick={() => a.archive(note.id, state !== "archived")}
      >
        {state === "archived" ? (
          <ArchiveRestore size={15} />
        ) : (
          <Archive size={15} />
        )}
      </Action>
      <Action label={t("В корзину")} onClick={() => void a.trash(note.id)}>
        <Trash2 size={15} />
      </Action>
    </div>
  );
}
