// Agent tools that change Notes (MCP): notes written as Markdown with
// checklists and [[links]], several in one call; edits; archive instead of
// delete. Ids come from notes_list / notes_get.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { agentTool, type AgentTool } from "../../../platform/agents/contracts";
import type { NotesService } from "../application/service";
import { changeNote, createNotes } from "../application/agentNotes";
import { NOTE_COLORS } from "../contracts";

const id = z.string().min(1).max(100);
const text = z
  .string()
  .max(200_000)
  .describe(
    "Markdown: paragraphs, # headings, - / 1. lists, - [ ] / - [x] checklist items, > quotes, ``` code, **bold**, *italic*, [links](https://…), [[Note title]] or [[note|card|star|design:<id>|Title]] links to items of the app.",
  );
const fields = {
  title: z.string().trim().max(200).optional(),
  text: text.optional(),
  labels: z
    .array(z.string().trim().min(1).max(60))
    .max(20)
    .optional()
    .describe("Label names; a missing one is made."),
  color: z.enum(NOTE_COLORS).optional(),
  pinned: z.boolean().optional(),
};

export function notesWriteTools(notes: () => NotesService): AgentTool[] {
  return [
    agentTool({
      name: "notes_create",
      title: "Create notes",
      description:
        "Creates one or more notes in one step (all or none): title, Markdown text with checklists and links, labels by name, color, pin. [[Title]] links to a note with that title, also one created in the same call. Returns the new ids in order.",
      input: z.object({
        notes: z.array(z.object(fields)).min(1).max(200),
      }),
      readOnly: false,
      changes: "notes",
      run: ({ notes: plans }) => ({
        notes: createNotes(notes(), plans, randomUUID),
      }),
    }),
    agentTool({
      name: "notes_update",
      title: "Edit a note",
      description:
        "Changes a note: title, text (Markdown, replaces the old text; the old one stays in the note's history), labels (replace the set), color, pin. Only the given fields change.",
      input: z.object({ noteId: id, ...fields }),
      readOnly: false,
      changes: "notes",
      run: ({ noteId, ...change }) => {
        changeNote(notes(), noteId, change);
        return { ok: true };
      },
    }),
    agentTool({
      name: "notes_archive",
      title: "Archive (delete) a note",
      description:
        "What 'delete' means for an agent: moves a note to the archive, where the user can restore it; `restore: true` brings it back. Nothing is removed for good.",
      input: z.object({ noteId: id, restore: z.boolean().optional() }),
      readOnly: false,
      changes: "notes",
      run: ({ noteId, restore }) => {
        notes().execute({
          type: "note.archive",
          id: noteId,
          archived: !restore,
        });
        return { ok: true, archived: !restore };
      },
    }),
  ];
}
