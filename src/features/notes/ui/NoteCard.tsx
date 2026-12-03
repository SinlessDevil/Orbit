// One note in the grid or list: cover, title, text preview with search
// highlights, labels and quick actions for its current state.
import {
  Archive,
  ArchiveRestore,
  Paperclip,
  Pin,
  PinOff,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import type { CSSProperties, HTMLAttributes } from "react";
import type { Note } from "../contracts";
import { useNotesModel } from "../presentation/NotesProvider";
import {
  highlightParts,
  labelsOf,
  previewText,
} from "../presentation/noteSelectors";
import { noteState } from "../domain/rules";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import { thumbnailUrl } from "../../../platform/files/presentation/media";
import { formatShortDate } from "../../../platform/localization/format";

function Highlighted({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightParts(text, query).map((p, i) =>
        p.match ? <mark key={i}>{p.text}</mark> : p.text,
      )}
    </>
  );
}

export function NoteCard({
  note,
  dragStyle,
  dragProps,
  dragging = false,
}: {
  note: Note;
  dragStyle?: CSSProperties;
  dragProps?: HTMLAttributes<HTMLElement>;
  dragging?: boolean;
}) {
  const vm = useNotesModel(),
    t = useTranslator(),
    language = useLanguage(),
    state = noteState(note),
    files = vm.attachmentsOf(note.id),
    cover = files.find((a) => a.id === note.coverId),
    coverUrl = cover && thumbnailUrl(cover.hash, cover),
    preview = previewText(note);
  const stop = (action: () => void) => (e: { stopPropagation(): void }) => {
    e.stopPropagation();
    action();
  };
  return (
    <article
      className={
        "note-card note-color-" +
        note.color +
        (dragging ? " is-dragging" : "") +
        (state === "trashed" ? " is-trashed" : "")
      }
      style={dragStyle}
      {...dragProps}
      tabIndex={0}
      role="button"
      aria-label={t("Открыть заметку {title}", {
        title: note.title || preview.slice(0, 40) || t("Без названия"),
      })}
      onClick={() => vm.actions.open(note.id)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter") vm.actions.open(note.id);
        else dragProps?.onKeyDown?.(e);
      }}
    >
      {coverUrl && (
        <div className="note-card-cover">
          <img src={coverUrl} alt="" loading="lazy" draggable={false} />
        </div>
      )}
      <div className="note-card-body">
        {note.title && (
          <h3>
            <Highlighted text={note.title} query={vm.query} />
          </h3>
        )}
        {preview ? (
          <p>
            <Highlighted text={preview} query={vm.query} />
          </p>
        ) : (
          !note.title &&
          !coverUrl && <p className="note-card-empty">{t("Пустая заметка")}</p>
        )}
        <div className="note-card-meta">
          {labelsOf(note, vm.data.labels).map((l) => (
            <span className={"note-chip note-tint-" + l.color} key={l.id}>
              {l.name}
            </span>
          ))}
          {files.length > (cover ? 1 : 0) && (
            <span className="note-card-files">
              <Paperclip size={12} />
              {files.length}
            </span>
          )}
          <time dateTime={note.updatedAt}>
            {formatShortDate(note.updatedAt, language)}
          </time>
        </div>
      </div>
      <div className="note-card-actions">
        {state === "active" && (
          <button
            type="button"
            className="icon-button"
            aria-label={note.pinned ? t("Открепить") : t("Закрепить")}
            aria-pressed={note.pinned}
            onClick={stop(() => vm.actions.togglePin(note.id, !note.pinned))}
          >
            {note.pinned ? <PinOff size={15} /> : <Pin size={15} />}
          </button>
        )}
        {state !== "trashed" && (
          <button
            type="button"
            className="icon-button"
            aria-label={
              state === "archived" ? t("Вернуть из архива") : t("В архив")
            }
            onClick={stop(() =>
              vm.actions.archive(note.id, state !== "archived"),
            )}
          >
            {state === "archived" ? (
              <ArchiveRestore size={15} />
            ) : (
              <Archive size={15} />
            )}
          </button>
        )}
        {state === "trashed" ? (
          <>
            <button
              type="button"
              className="icon-button"
              aria-label={t("Восстановить")}
              onClick={stop(() => vm.actions.restore(note.id))}
            >
              <RotateCcw size={15} />
            </button>
            <button
              type="button"
              className="icon-button danger"
              aria-label={t("Удалить навсегда")}
              onClick={stop(() => void vm.actions.deleteForever(note.id))}
            >
              <X size={15} />
            </button>
          </>
        ) : (
          <button
            type="button"
            className="icon-button"
            aria-label={t("В корзину")}
            onClick={stop(() => void vm.actions.trash(note.id))}
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
    </article>
  );
}
