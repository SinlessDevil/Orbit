// "Linked from": notes whose text links to this one. Click opens that note.
import { CornerDownRight } from "lucide-react";
import type { Note } from "../contracts";
import { useNotesModel } from "../presentation/NotesProvider";
import { backlinks, noteTitle } from "../presentation/noteSelectors";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";

export function NoteBacklinks({ note }: { note: Note }) {
  const vm = useNotesModel(),
    t = useTranslator(),
    from = backlinks(vm.data, note.id);
  if (!from.length) return null;
  return (
    <section className="note-backlinks" aria-label={t("Ссылаются сюда")}>
      <h3>
        <CornerDownRight size={15} />
        {t("Ссылаются сюда")}
        <span>{from.length}</span>
      </h3>
      <div>
        {from.map((n) => (
          <button
            type="button"
            key={n.id}
            className="note-backlink"
            onClick={() => vm.actions.openLink("note", n.id)}
          >
            {noteTitle(n) || t("Без названия")}
          </button>
        ))}
      </div>
    </section>
  );
}
