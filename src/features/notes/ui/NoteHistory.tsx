// Version history of a note: earlier states saved automatically while it was
// edited (at most one every few minutes). Choose a version to read it; "Restore"
// puts it back and keeps the current text as a version too.
import { useEffect, useState } from "react";
import { History, RotateCcw } from "lucide-react";
import type { Note, NoteVersion } from "../contracts";
import { plainTextOf } from "../domain/document";
import { useNotesModel } from "../presentation/NotesProvider";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import { formatTimestamp } from "../../../platform/localization/format";

export function NoteHistory({
  note,
  onRestored,
}: {
  note: Note;
  onRestored: () => void;
}) {
  const vm = useNotesModel(),
    t = useTranslator(),
    language = useLanguage();
  const [versions, setVersions] = useState<NoteVersion[] | null>(null),
    [selected, setSelected] = useState<string | null>(null);
  // Reload when the note changes: an edit may have saved a new version.
  useEffect(() => {
    let alive = true;
    void vm.actions.loadVersions(note.id).then((v) => {
      if (alive) setVersions(v);
    });
    return () => {
      alive = false;
    };
  }, [note.id, note.updatedAt]);
  const chosen = versions?.find((v) => v.id === selected) ?? null;
  return (
    <aside className="note-history" aria-label={t("История версий")}>
      <h3>
        <History size={15} />
        {t("История версий")}
      </h3>
      {versions === null ? null : versions.length === 0 ? (
        <p className="notes-hint">
          {t(
            "Пока пусто. Версии сохраняются сами, пока вы редактируете заметку, — не чаще раза в 10 минут.",
          )}
        </p>
      ) : (
        <ul>
          {versions.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                aria-pressed={v.id === selected}
                onClick={() => setSelected(v.id === selected ? null : v.id)}
              >
                <strong>{formatTimestamp(v.createdAt, language)}</strong>
                <span>
                  {v.title ||
                    plainTextOf(v.document).split("\n")[0] ||
                    t("Пустая заметка")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {chosen && (
        <div className="note-history-preview">
          <div className="note-readonly-text">
            {plainTextOf(chosen.document) || t("Пустая заметка")}
          </div>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              if (await vm.actions.restoreVersion(note.id, chosen.id)) {
                setSelected(null);
                onRestored();
              }
            }}
          >
            <RotateCcw size={14} />
            {t("Вернуть эту версию")}
          </button>
        </div>
      )}
    </aside>
  );
}
