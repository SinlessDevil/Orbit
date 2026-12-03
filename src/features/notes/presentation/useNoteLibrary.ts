// Notes ViewModel part for templates, version history and links: creating
// notes from built-in or saved templates, saving a note as a template, loading
// and restoring versions, and opening linked notes, cards and stars.
import type {
  NoteVersion,
  NotesClient,
  NotesCommand,
  NotesLinkPort,
  NotesSnapshot,
} from "../contracts";
import type { AppInteractions } from "../../../app/presentation/interactions";
import type { LinkKind } from "../domain/document";
import { BUILT_IN_TEMPLATES } from "./builtInTemplates";

export function useNoteLibrary({
  client,
  run,
  enqueue,
  flush,
  open,
  showNotes,
  labelId,
  links,
  interactions,
  t,
}: {
  client: NotesClient;
  run: (c: NotesCommand) => Promise<NotesSnapshot | null>;
  enqueue: (
    fn: () => Promise<NotesSnapshot | null>,
  ) => Promise<NotesSnapshot | null>;
  /** Saves drafts and waits for pending writes. */
  flush: () => Promise<void>;
  open: (id: string | null) => void;
  /** Leaves archive, trash or templates so a new note is visible. */
  showNotes: () => void;
  /** The open label: a new note gets it. */
  labelId: string | null;
  links: NotesLinkPort | null;
  interactions: AppInteractions;
  t: (key: string, values?: Record<string, string | number>) => string;
}) {
  const created = async (id: string, c: NotesCommand) => {
    if (await run(c)) open(id);
  };
  return {
    builtInTemplates: BUILT_IN_TEMPLATES,
    /** A new note from a built-in template, opened in the editor. */
    createFromBuiltIn: async (key: string) => {
      const template = BUILT_IN_TEMPLATES.find((b) => b.key === key);
      if (!template) return;
      showNotes();
      const id = crypto.randomUUID();
      await created(id, {
        type: "note.create",
        id,
        ...template.build(t),
        labelIds: labelId ? [labelId] : [],
      });
    },
    /** A new note from a saved template (checklists start unchecked). */
    createFromTemplate: async (templateId: string) => {
      showNotes();
      const id = crypto.randomUUID();
      await created(id, { type: "note.fromTemplate", templateId, id });
    },
    saveAsTemplate: async (noteId: string) => {
      const s = await run({
        type: "note.saveAsTemplate",
        id: noteId,
        templateId: crypto.randomUUID(),
      });
      if (s) interactions.notify(t("Шаблон сохранён. Он в разделе «Шаблоны»."));
    },
    deleteTemplate: async (id: string) => {
      if (
        await interactions.ask({
          title: t("Удалить шаблон?"),
          description: t("Заметки, созданные из него, останутся."),
          confirm: true,
          danger: true,
          submit: t("Удалить"),
        })
      ) {
        open(null);
        await run({ type: "template.delete", id });
      }
    },
    /** Earlier versions of a note, newest first; [] if loading failed. */
    loadVersions: (noteId: string): Promise<NoteVersion[]> =>
      client.versions(noteId).catch((e) => {
        interactions.notify(String(e));
        return [];
      }),
    restoreVersion: async (noteId: string, versionId: string) =>
      Boolean(
        await run({ type: "note.restoreVersion", id: noteId, versionId }),
      ),
    /** Writes every note (not trash or templates) as Markdown files. */
    exportMarkdown: async () => {
      await flush();
      try {
        const result = await client.exportMarkdown();
        if (result)
          interactions.notify(
            t("Экспортировано заметок: {count}. Папка: {folder}", result),
          );
      } catch (e) {
        interactions.notify(e instanceof Error ? e.message : String(e));
      }
    },
    /** Imports Markdown files as new notes (labels and [[links]] kept). */
    importMarkdown: () =>
      enqueue(async () => {
        const result = await client.importMarkdown();
        if (!result) return null;
        showNotes();
        interactions.notify(
          t("Импортировано заметок: {count}.", { count: result.count }),
        );
        return result.snapshot;
      }),
    /** Cards and stars a note may link to (empty without the shell port). */
    externalTargets: () => links?.targets() ?? [],
    /** Follows a link: another note opens here, a card or star in its section. */
    openLink: (kind: LinkKind, id: string) => {
      if (kind === "note") open(id);
      else if (links) {
        open(null);
        links.open(kind, id);
      }
    },
  };
}
