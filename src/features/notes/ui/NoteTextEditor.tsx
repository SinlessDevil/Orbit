// The note's rich text: the shared editor plus Notes' own features —
// checklists, [[links]] with suggestions, and live titles of linked notes,
// cards, stars and designs. Text changes go to the ViewModel as drafts.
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
import { NOTE_EDITOR_EXTENSIONS } from "./noteEditorExtensions";
import {
  LinkResolverContext,
  type LinkResolver,
} from "../../../platform/links/ui/LinkNode";
import {
  LinkSuggest,
  type LinkCandidate,
} from "../../../platform/links/ui/LinkSuggest";
import { resolveLink, searchTargets } from "../../../platform/links/targets";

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
  const resolver: LinkResolver = {
    missingLabel: t("Объект удалён или недоступен"),
    open: vm.actions.openLink,
    resolve: (kind: LinkKind, id: string, fallback: string) => {
      if (kind === "note") {
        const target = vm.data.notes.find((n) => n.id === id);
        return target && !target.trashedAt
          ? { title: noteTitle(target) || t("Без названия"), state: "ok" }
          : { title: fallback, state: "missing" };
      }
      return resolveLink(vm.actions.externalTargets(), kind, id, fallback);
    },
  };
  const search = (query: string): LinkCandidate[] => {
    const notes = linkableNotes(vm.data, query, note.id).map((n) => ({
      kind: "note" as const,
      id: n.id,
      title: noteTitle(n) || t("Без названия"),
      context: t("Заметка"),
    }));
    const others = searchTargets(
      vm.actions.externalTargets(),
      query,
      undefined,
      6,
    );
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
        label: t("Ссылка на заметку, задачу, звезду или макет"),
        isActive: () => false,
        run: (e) => e.chain().focus().insertContent("[[").run(),
      },
    ],
    [t],
  );
  return (
    <LinkResolverContext.Provider value={resolver}>
      <RichTextEditor
        sessionKey={note.id + ":" + revision}
        document={note.document}
        language={language}
        label={t("Текст заметки")}
        placeholder={t(
          "Пишите здесь. [[ — ссылка на заметку, задачу, звезду или макет",
        )}
        extensions={NOTE_EDITOR_EXTENSIONS}
        actions={actions}
        onChange={(document) => vm.actions.editDocument(note.id, document)}
        onRequestLink={vm.actions.requestLink}
        onOpenLink={vm.actions.openExternal}
      >
        {(editor) => <LinkSuggest editor={editor} search={search} />}
      </RichTextEditor>
    </LinkResolverContext.Provider>
  );
}
