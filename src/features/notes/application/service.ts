// Notes use cases: validates every command, applies its rules and runs it in
// one transaction. Returns the new snapshot; invalid requests throw.
import type { NotesCommand, NotesSnapshot } from "../contracts";
import { id, notesCommandSchema } from "./commandSchema";
import {
  keepVersionBeforeEdit,
  noteFromTemplate,
  restoreVersion,
  saveAsTemplate,
  type CopyContext,
} from "./templatesAndVersions";
import {
  exportMarkdown,
  importMarkdown,
  type MarkdownSource,
} from "./markdownTransfer";
import { z } from "zod";
import type { FileStoragePort, NotesRepository } from "./ports";
import {
  assertOneSection,
  isBlank,
  noteState,
  topPosition,
} from "../domain/rules";
import { plainTextOf } from "../domain/document";
import { EMPTY_RICH_DOCUMENT } from "../../../platform/text/document";

export class NotesService {
  constructor(
    private readonly repository: NotesRepository,
    private readonly files: FileStoragePort,
    private readonly createId: () => string,
    private readonly now: () => string,
  ) {}
  load(): NotesSnapshot {
    return this.repository.snapshot();
  }
  /** Several commands as one transaction (an agent's batch): all or none. */
  executeAll(inputs: readonly unknown[]): NotesSnapshot {
    const commands = inputs.map(
      (input) => notesCommandSchema.parse(input) as NotesCommand,
    );
    this.repository.transaction(() => commands.forEach((c) => this.apply(c)));
    return this.load();
  }
  execute(input: unknown): NotesSnapshot {
    const c = notesCommandSchema.parse(input) as NotesCommand;
    this.repository.transaction(() => this.apply(c));
    return this.load();
  }
  private apply(c: NotesCommand) {
    const r = this.repository,
      at = this.now();
    switch (c.type) {
      case "note.create": {
        const state = r.snapshot();
        if (state.notes.some((n) => n.id === c.id))
          throw new Error("Заметка с таким идентификатором уже есть.");
        this.assertLabels(c.labelIds || []);
        const document = c.document || EMPTY_RICH_DOCUMENT;
        r.insertNote({
          id: c.id,
          title: c.title || "",
          document,
          plainText: plainTextOf(document),
          color: "default",
          pinned: false,
          position: topPosition(
            state.notes.filter(
              (n) => !n.isTemplate && noteState(n) === "active" && !n.pinned,
            ),
          ),
          labelIds: [],
          coverId: null,
          archivedAt: null,
          trashedAt: null,
          isTemplate: false,
          createdAt: at,
          updatedAt: at,
        });
        if (c.labelIds?.length) r.setNoteLabels(c.id, c.labelIds);
        return;
      }
      case "note.update": {
        const note = this.editable(c.id);
        if (
          (c.title !== undefined && c.title !== note.title) ||
          (c.document !== undefined && c.document !== note.document)
        )
          keepVersionBeforeEdit(this.copyContext(at), note);
        r.updateNote(c.id, {
          title: c.title,
          document: c.document,
          plainText:
            c.document === undefined ? undefined : plainTextOf(c.document),
          color: c.color,
          updatedAt: at,
        });
        return;
      }
      case "note.pin": {
        const note = this.notTemplate(c.id);
        if (noteState(note) !== "active")
          throw new Error("Закрепить можно только активную заметку.");
        if (note.pinned === c.pinned) return;
        r.updateNote(c.id, {
          pinned: c.pinned,
          position: topPosition(
            r
              .snapshot()
              .notes.filter(
                (n) => noteState(n) === "active" && n.pinned === c.pinned,
              ),
          ),
        });
        return;
      }
      case "note.labels":
        this.editable(c.id);
        this.assertLabels(c.labelIds);
        r.setNoteLabels(c.id, [...new Set(c.labelIds)]);
        return;
      case "notes.reorder":
        assertOneSection(c.ids, r.snapshot().notes);
        c.ids.forEach((noteId, index) =>
          r.updateNote(noteId, { position: index }),
        );
        return;
      case "note.archive": {
        const note = this.notTemplate(c.id);
        if (Boolean(note.archivedAt) === c.archived) return;
        r.updateNote(c.id, {
          archivedAt: c.archived ? at : null,
          pinned: c.archived ? false : note.pinned,
          position: topPosition(r.snapshot().notes),
        });
        return;
      }
      case "note.trash": {
        const note = this.notTemplate(c.id, true);
        if (note.trashedAt) throw new Error("Заметка уже в корзине.");
        r.updateNote(c.id, { trashedAt: at, pinned: false });
        return;
      }
      case "note.restore":
        if (!r.getNote(c.id).trashedAt)
          throw new Error("Заметка не в корзине.");
        r.updateNote(c.id, {
          trashedAt: null,
          position: topPosition(r.snapshot().notes),
        });
        return;
      case "note.delete":
        if (!r.getNote(c.id).trashedAt)
          throw new Error("Окончательно удалить можно только из корзины.");
        r.deleteNotes([c.id]);
        return;
      case "note.discard": {
        const state = r.snapshot(),
          note = r.getNote(c.id);
        if (
          !isBlank(
            note,
            state.attachments.filter((a) => a.noteId === c.id).length,
          )
        )
          throw new Error("Заметка не пустая.");
        r.deleteNotes([c.id]);
        return;
      }
      case "trash.empty":
        r.deleteNotes(
          r
            .snapshot()
            .notes.filter((n) => n.trashedAt)
            .map((n) => n.id),
        );
        return;
      case "archive.purge":
        r.deleteNotes(
          r
            .snapshot()
            .notes.filter((n) => n.archivedAt || n.trashedAt)
            .map((n) => n.id),
        );
        return;
      case "data.clear": {
        const all = r.snapshot();
        r.deleteNotes(all.notes.map((n) => n.id));
        for (const label of all.labels) r.deleteLabel(label.id);
        return;
      }
      case "note.saveAsTemplate":
        saveAsTemplate(this.copyContext(at), c.id, c.templateId);
        return;
      case "note.fromTemplate":
        noteFromTemplate(this.copyContext(at), c.templateId, c.id);
        return;
      case "template.delete":
        if (!r.getNote(c.id).isTemplate) throw new Error("Шаблон не найден.");
        r.deleteNotes([c.id]);
        return;
      case "note.restoreVersion":
        restoreVersion(this.copyContext(at), this.editable(c.id), c.versionId);
        return;
      case "label.create": {
        const labels = r.snapshot().labels;
        this.assertUniqueName(c.name, labels);
        r.insertLabel({
          id: this.createId(),
          name: c.name,
          color: c.color || "violet",
          position: labels.length
            ? Math.max(...labels.map((l) => l.position)) + 1
            : 0,
        });
        return;
      }
      case "label.update":
        r.getLabel(c.id);
        if (c.name !== undefined)
          this.assertUniqueName(
            c.name,
            r.snapshot().labels.filter((l) => l.id !== c.id),
          );
        r.updateLabel(c.id, { name: c.name, color: c.color });
        return;
      case "label.delete":
        r.getLabel(c.id);
        r.deleteLabel(c.id);
        return;
      case "attachment.remove": {
        const a = r.getAttachment(c.id);
        this.editable(a.noteId);
        r.removeAttachment(a.id);
        return;
      }
      case "attachment.cover": {
        this.editable(c.noteId);
        if (c.attachmentId) {
          const a = r.getAttachment(c.attachmentId);
          if (a.noteId !== c.noteId || !a.mime.startsWith("image/"))
            throw new Error("Это изображение не принадлежит заметке.");
        }
        r.updateNote(c.noteId, { coverId: c.attachmentId });
        return;
      }
    }
  }
  private copyContext(at: string): CopyContext {
    return { repository: this.repository, createId: this.createId, at };
  }
  /** Pin, archive and trash apply to notes, not to templates. */
  private notTemplate(noteId: string, inTrashToo = false) {
    const note = inTrashToo
      ? this.repository.getNote(noteId)
      : this.editable(noteId);
    if (note.isTemplate)
      throw new Error(
        "Шаблон нельзя закрепить, архивировать или удалить в корзину.",
      );
    return note;
  }
  /** File contents and attachment copies of a Markdown export. */
  exportMarkdown() {
    return exportMarkdown(this.repository.snapshot());
  }
  /** Imports Markdown files as notes; returns the snapshot and the count. */
  async importMarkdown(
    sources: MarkdownSource[],
    findFile: (fileIndex: number, path: string) => string | null,
  ) {
    z.array(
      z.object({ name: z.string().max(260), text: z.string().max(5_000_000) }),
    )
      .min(1)
      .max(500, "Импортируйте не больше 500 файлов за раз.")
      .parse(sources);
    const count = await importMarkdown(
      {
        repository: this.repository,
        files: this.files,
        createId: this.createId,
        now: this.now,
      },
      sources,
      findFile,
    );
    return { snapshot: this.load(), count };
  }
  /** Saved earlier versions of a note, newest first. */
  versions(noteId: string) {
    this.repository.getNote(id.parse(noteId));
    return this.repository.versions(noteId);
  }
  /** A note that may change: anything not in the trash. */
  private editable(noteId: string) {
    const note = this.repository.getNote(noteId);
    if (note.trashedAt)
      throw new Error("Заметка в корзине. Сначала восстановите её.");
    return note;
  }
  private assertLabels(ids: readonly string[]) {
    for (const labelId of ids) this.repository.getLabel(labelId);
  }
  private assertUniqueName(name: string, labels: { name: string }[]) {
    const key = name.trim().toLocaleLowerCase();
    if (labels.some((l) => l.name.toLocaleLowerCase() === key))
      throw new Error("Метка с таким названием уже есть.");
  }
  async importFiles(noteId: string, paths: readonly string[]) {
    this.editable(id.parse(noteId));
    if (paths.length > 30)
      throw new Error("Добавьте не больше 30 файлов за один раз.");
    for (const source of paths) {
      const file = await this.files.ingest(source);
      this.repository.transaction(() =>
        this.repository.addAttachment(noteId, file, this.createId()),
      );
    }
    return this.load();
  }
  async pasteImage(noteId: string) {
    this.editable(id.parse(noteId));
    const file = await this.files.pasteImage();
    if (!file) return null;
    this.repository.transaction(() =>
      this.repository.addAttachment(noteId, file, this.createId()),
    );
    return this.load();
  }
  async openAttachment(attachmentId: string) {
    await this.files.open(
      this.repository.getAttachment(id.parse(attachmentId)),
    );
  }
}
