// Markdown export and import use cases. Export prepares file contents and the
// attachment copies (the infrastructure writes them); import creates notes,
// missing labels and links in one transaction, then attaches local files.
import type { Note, NotesSnapshot } from "../contracts";
import type { FileStoragePort, NotesRepository } from "./ports";
import { noteState, topPosition } from "../domain/rules";
import { plainTextOf } from "../domain/document";
import { markdownFileName, noteToMarkdown } from "../domain/markdownExport";
import { markdownTitle, markdownToNote } from "../domain/markdownImport";

export interface MarkdownExport {
  files: { path: string; content: string }[];
  copies: { hash: string; path: string }[];
  count: number;
}
/** Active notes go to the folder root, archived ones to archive/. */
export function exportMarkdown(state: NotesSnapshot): MarkdownExport {
  const labels = new Map(state.labels.map((l) => [l.id, l.name])),
    taken = new Set<string>(),
    out: MarkdownExport = { files: [], copies: [], count: 0 };
  const notes = state.notes.filter((n) => !n.isTemplate && !n.trashedAt);
  for (const note of notes) {
    const folder = noteState(note) === "archived" ? "archive/" : "",
      file = markdownFileName(note.title || plainTextOf(note.document), taken),
      base = file.replace(/\.md$/, ""),
      usedNames = new Set<string>();
    const files = state.attachments
      .filter((a) => a.noteId === note.id)
      .map((a) => {
        let name = a.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_"),
          n = 2;
        while (usedNames.has(name.toLowerCase()))
          name = name.replace(/(\.[^.]*)?$/, " (" + n++ + ")$1");
        usedNames.add(name.toLowerCase());
        const path = "attachments/" + base + "/" + name;
        out.copies.push({ hash: a.hash, path: folder + path });
        return { name: a.name, path, image: a.mime.startsWith("image/") };
      });
    out.files.push({
      path: folder + file,
      content: noteToMarkdown(
        note,
        note.labelIds.map((id) => labels.get(id) ?? "").filter(Boolean),
        files,
      ),
    });
    out.count++;
  }
  return out;
}

export interface MarkdownSource {
  name: string;
  text: string;
}
/**
 * Creates one note per file. [[Title]] links resolve to existing notes or to
 * other imported files. `findFile` maps a referenced path (relative to the
 * file) to an absolute path, or null when it does not exist.
 */
export async function importMarkdown(
  deps: {
    repository: NotesRepository;
    files: FileStoragePort;
    createId: () => string;
    now: () => string;
  },
  sources: MarkdownSource[],
  findFile: (fileIndex: number, path: string) => string | null,
) {
  const r = deps.repository,
    state = r.snapshot(),
    at = deps.now();
  const byTitle = new Map<string, { id: string; title: string }>();
  for (const n of state.notes)
    if (!n.isTemplate && !n.trashedAt && n.title)
      byTitle.set(n.title.toLocaleLowerCase(), { id: n.id, title: n.title });
  const planned = sources.map((s) => {
    const id = deps.createId(),
      title = markdownTitle(s.text, s.name);
    if (!byTitle.has(title.toLocaleLowerCase()))
      byTitle.set(title.toLocaleLowerCase(), { id, title });
    return { id, source: s };
  });
  const resolve = (title: string) =>
    byTitle.get(title.trim().toLocaleLowerCase()) ?? null;
  const parsed = planned.map((p) => ({
    id: p.id,
    note: markdownToNote(p.source.text, p.source.name, resolve),
  }));
  r.transaction(() => {
    const labels = new Map(
      r.snapshot().labels.map((l) => [l.name.toLocaleLowerCase(), l.id]),
    );
    let position = topPosition(
      state.notes.filter(
        (n) => !n.isTemplate && noteState(n) === "active" && !n.pinned,
      ),
    );
    for (const { id, note } of parsed) {
      const labelIds = note.labels.map((name) => {
        const key = name.toLocaleLowerCase();
        if (!labels.has(key)) {
          const labelId = deps.createId();
          r.insertLabel({
            id: labelId,
            name: name.slice(0, 60),
            color: "violet",
            position: labels.size,
          });
          labels.set(key, labelId);
        }
        return labels.get(key)!;
      });
      const record: Note = {
        id,
        title: note.title,
        document: note.document,
        plainText: plainTextOf(note.document),
        color: "default",
        pinned: false,
        position: position--,
        labelIds: [],
        coverId: null,
        archivedAt: null,
        trashedAt: null,
        isTemplate: false,
        createdAt: at,
        updatedAt: at,
      };
      r.insertNote(record);
      r.setNoteLabels(id, [...new Set(labelIds)]);
    }
  });
  let attached = 0;
  for (const [index, { id, note }] of parsed.entries())
    for (const path of note.files) {
      const absolute = findFile(index, path);
      if (!absolute || attached >= 200) continue;
      const file = await deps.files.ingest(absolute);
      r.transaction(() => r.addAttachment(id, file, deps.createId()));
      attached++;
    }
  return parsed.length;
}
