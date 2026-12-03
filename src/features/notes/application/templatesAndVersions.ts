// Note use cases that copy content: templates (note ⇄ template) and the
// version history (keep the text before an edit, put an earlier one back).
// Called by NotesService inside its transaction.
import type { Note } from "../contracts";
import type { NotesRepository } from "./ports";
import {
  VERSIONS_PER_NOTE,
  needsVersion,
  noteState,
  topPosition,
} from "../domain/rules";
import { plainTextOf, uncheckAll } from "../domain/document";

export interface CopyContext {
  repository: NotesRepository;
  createId: () => string;
  at: string;
}

/** Inserts a copy of a note (text, color, labels, files) under a new id. */
function copyNote(
  { repository: r, createId, at }: CopyContext,
  source: Note,
  id: string,
  patch: Pick<Note, "isTemplate" | "position" | "document">,
) {
  if (r.snapshot().notes.some((n) => n.id === id))
    throw new Error("Заметка с таким идентификатором уже есть.");
  r.insertNote({
    ...source,
    ...patch,
    id,
    plainText: plainTextOf(patch.document),
    pinned: false,
    labelIds: [],
    coverId: null,
    archivedAt: null,
    trashedAt: null,
    createdAt: at,
    updatedAt: at,
  });
  r.setNoteLabels(id, source.labelIds);
  r.copyAttachments(source.id, id, createId);
}

export function saveAsTemplate(
  ctx: CopyContext,
  noteId: string,
  templateId: string,
) {
  const note = ctx.repository.getNote(noteId);
  if (note.isTemplate) throw new Error("Это уже шаблон.");
  if (note.trashedAt)
    throw new Error("Заметка в корзине. Сначала восстановите её.");
  copyNote(ctx, note, templateId, {
    isTemplate: true,
    document: note.document,
    position: topPosition(
      ctx.repository.snapshot().notes.filter((n) => n.isTemplate),
    ),
  });
}

export function noteFromTemplate(
  ctx: CopyContext,
  templateId: string,
  noteId: string,
) {
  const template = ctx.repository.getNote(templateId);
  if (!template.isTemplate) throw new Error("Шаблон не найден.");
  copyNote(ctx, template, noteId, {
    isTemplate: false,
    document: uncheckAll(template.document),
    position: topPosition(
      ctx.repository
        .snapshot()
        .notes.filter(
          (n) => !n.isTemplate && noteState(n) === "active" && !n.pinned,
        ),
    ),
  });
}

/**
 * Before an edit of the title or text: keeps the current state as a version
 * unless one was kept a few minutes ago (typing makes one version, not many).
 */
export function keepVersionBeforeEdit(ctx: CopyContext, note: Note) {
  if (!note.title.trim() && !note.plainText.trim()) return;
  const last = ctx.repository.versions(note.id)[0]?.createdAt ?? null;
  if (needsVersion(last, ctx.at)) keepVersion(ctx, note);
}

function keepVersion({ repository: r, createId, at }: CopyContext, note: Note) {
  r.addVersion(
    {
      id: createId(),
      noteId: note.id,
      title: note.title,
      document: note.document,
      createdAt: at,
    },
    VERSIONS_PER_NOTE,
  );
}

/** Puts an earlier version back; the current text is kept as a version. */
export function restoreVersion(
  ctx: CopyContext,
  note: Note,
  versionId: string,
) {
  const version = ctx.repository.getVersion(versionId);
  if (version.noteId !== note.id)
    throw new Error("Эта версия принадлежит другой заметке.");
  keepVersion(ctx, note);
  ctx.repository.updateNote(note.id, {
    title: version.title,
    document: version.document,
    plainText: plainTextOf(version.document),
    updatedAt: ctx.at,
  });
}
