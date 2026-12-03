// Input validation of every Notes command (renderer data is untrusted).
import { z } from "zod";
import { NOTE_COLORS } from "../contracts";
import { noteDocument } from "../domain/document";

export const id = z.string().uuid();
const title = z.string().trim().max(200),
  labelName = z
    .string()
    .trim()
    .min(1, "Название метки не может быть пустым")
    .max(60),
  color = z.enum(NOTE_COLORS),
  labelIds = z.array(id).max(50);
export const notesCommandSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("note.create"),
      id,
      title: title.optional(),
      document: noteDocument.optional(),
      labelIds: labelIds.optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("note.update"),
      id,
      title: title.optional(),
      document: noteDocument.optional(),
      color: color.optional(),
    })
    .strict(),
  z.object({ type: z.literal("note.pin"), id, pinned: z.boolean() }).strict(),
  z.object({ type: z.literal("note.labels"), id, labelIds }).strict(),
  z
    .object({
      type: z.literal("notes.reorder"),
      ids: z.array(id).min(1).max(10000),
    })
    .strict(),
  z
    .object({ type: z.literal("note.archive"), id, archived: z.boolean() })
    .strict(),
  z.object({ type: z.literal("note.trash"), id }).strict(),
  z.object({ type: z.literal("note.restore"), id }).strict(),
  z.object({ type: z.literal("note.delete"), id }).strict(),
  z.object({ type: z.literal("note.discard"), id }).strict(),
  z.object({ type: z.literal("trash.empty") }).strict(),
  z.object({ type: z.literal("archive.purge") }).strict(),
  z.object({ type: z.literal("data.clear") }).strict(),
  z
    .object({ type: z.literal("note.saveAsTemplate"), id, templateId: id })
    .strict(),
  z
    .object({ type: z.literal("note.fromTemplate"), templateId: id, id })
    .strict(),
  z.object({ type: z.literal("template.delete"), id }).strict(),
  z
    .object({ type: z.literal("note.restoreVersion"), id, versionId: id })
    .strict(),
  z
    .object({
      type: z.literal("label.create"),
      name: labelName,
      color: color.optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("label.update"),
      id,
      name: labelName.optional(),
      color: color.optional(),
    })
    .strict(),
  z.object({ type: z.literal("label.delete"), id }).strict(),
  z.object({ type: z.literal("attachment.remove"), id }).strict(),
  z
    .object({
      type: z.literal("attachment.cover"),
      noteId: id,
      attachmentId: id.nullable(),
    })
    .strict(),
]);
