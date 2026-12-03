// The note's rich text: the shared editor plus Notes' own features —
// checklists, [[links]] with suggestions, and live titles of linked notes,
// cards and stars. Text changes go to the ViewModel as drafts.
import { useMemo } from "react";
import { Link2, ListChecks } from "lucide-react";
import type { Note } from "../contracts";
import type { LinkKind } from "../domain/document";
import { useNotesModel } from "../presentation/NotesProvider";
import { linkableNotes, noteTitle } from "../presentation/noteSelectors";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import {
  RichTextEditor,
  type EditorAction,
} from "../../../platform/editor/ui/RichTextEditor";
import {
  NOTE_EDITOR_EXTENSIONS,
  NoteLinkContext,
  type NoteLinkResolver,
} from "./noteEditorExtensions";
import { NoteLinkSuggest, type LinkCandidate } from "./NoteLinkSuggest";

export function NoteTextEditor({
  note,
  revision,
}: {
  note: Note;
  /** Changes when the text is replaced from outside (version restore). */
  revision: number;
}) {
  const vm = useNotesModel(),
    t = useTranslator(),
    language = useLanguage();
  const resolver: NoteLinkResolver = {
    missingLabel: t("Объект удалён или недоступен"),
    open: vm.actions.openLink,
    resolve: (kind: LinkKind, id: string, fallback: string) => {
      if (kind === "note") {
        const target = vm.data.notes.find((n) => n.id === id);
        return target && !target.trashedAt
          ? { title: noteTitle(target) || t("Без названия"), state: "ok" }
          : { title: fallback, state: "missing" };
      }
      const target = vm.actions
        .externalTargets()
        .find((x) => x.kind === kind && x.id === id);
      if (!target) return { title: fallback, state: "missing" };
      return {
        title: target.title,
        state: target.done ? "done" : target.archived ? "archived" : "ok",
      };
    },
  };
  const search = (query: string): LinkCandidate[] => {
    const q = query.trim().toLocaleLowerCase();
    const notes = linkableNotes(vm.data, query, note.id).map((n) => ({
      kind: "note" as const,
      id: n.id,
      title: noteTitle(n) || t("Без названия"),
      context: t("Заметка"),
    }));
    const others = vm.actions
      .externalTargets()
      .filter((x) => !x.archived && x.title.toLocaleLowerCase().includes(q))
      .slice(0, 6)
      .map((x) => ({ ...x }));
    return [...notes, ...others].slice(0, 8);
  };
  const actions: EditorAction[] = useMemo(
    () => [
      {
        icon: ListChecks,
        label: t("Чек-лист"),
        isActive: (e) => e.isActive("taskList"),
        run: (e) => e.chain().focus().toggleTaskList().run(),
      },
      {
        icon: Link2,
        label: t("Ссылка на заметку, задачу или звезду"),
        isActive: () => false,
        run: (e) => e.chain().focus().insertContent("[[").run(),
      },
    ],
    [t],
  );
  return (
    <NoteLinkContext.Provider value={resolver}>
      <RichTextEditor
        sessionKey={note.id + ":" + revision}
        document={note.document}
        language={language}
        label={t("Текст заметки")}
        placeholder={t(
          "Пишите здесь. [[ — ссылка на заметку, задачу или звезду",
        )}
        extensions={NOTE_EDITOR_EXTENSIONS}
        actions={actions}
        onChange={(document) => vm.actions.editDocument(note.id, document)}
        onRequestLink={vm.actions.requestLink}
        onOpenLink={vm.actions.openExternal}
      >
        {(editor) => <NoteLinkSuggest editor={editor} search={search} />}
      </RichTextEditor>
    </NoteLinkContext.Provider>
  );
}
