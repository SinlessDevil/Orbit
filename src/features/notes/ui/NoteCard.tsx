// One note in the grid or list: cover, title, text preview with search
// highlights, labels and quick actions for its current state.
import { Paperclip } from "lucide-react";
import type { CSSProperties, HTMLAttributes } from "react";
import type { Note } from "../contracts";
import { useNotesModel } from "../presentation/NotesProvider";
import {
  highlightParts,
  labelsOf,
  noteProgress,
  previewText,
} from "../presentation/noteSelectors";
import { NoteCardActions } from "./NoteCardActions";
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
    preview = previewText(note),
    progress = noteProgress(note);
  return (
    <article
      className={
        "note-card tint-" +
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
        {progress.total > 0 && (
          <div
            className={
              "note-progress" +
              (progress.done === progress.total ? " is-complete" : "")
            }
            role="img"
            aria-label={t("Выполнено {done} из {total}", progress)}
          >
            <span>
              <i
                style={{
                  width: (progress.done / progress.total) * 100 + "%",
                }}
              />
            </span>
            {progress.done}/{progress.total}
          </div>
        )}
        <div className="note-card-meta">
          {labelsOf(note, vm.data.labels).map((l) => (
            <span className={"note-chip tint-" + l.color} key={l.id}>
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
      <NoteCardActions note={note} />
    </article>
  );
}
