// Agent tools of Notes (MCP): finding and reading notes. A note's text is
// Markdown with [[links]] to notes, cards, stars and designs. Changes will
// go through the Notes commands, like the interface's.
import { z } from "zod";
import { agentTool, type AgentTool } from "../../../platform/agents/contracts";
import { documentToMarkdown } from "../../../platform/text/markdown";
import type { NotesService } from "../application/service";
import type { Note, NotesSnapshot } from "../contracts";
import { noteState } from "../domain/rules";

const id = z.string().min(1).max(100);
const visible = (n: Note) => !n.isTemplate && !n.trashedAt;

/** Notes count, for the workspace overview. */
export function notesSummary(s: NotesSnapshot) {
  const notes = s.notes.filter((n) => visible(n) && !n.archivedAt);
  return {
    notes: notes.length,
    pinned: notes
      .filter((n) => n.pinned)
      .map((n) => ({ id: n.id, title: n.title })),
    labels: s.labels.map((l) => l.name),
  };
}

export function notesAgentTools(notes: () => NotesService): AgentTool[] {
  return [
    agentTool({
      name: "notes_list",
      title: "Find notes",
      description:
        "Lists notes, newest first, with id, title, labels, pin, color and the start of the text. `query` filters by words in the title or text; `label` by label name.",
      input: z.object({
        query: z.string().max(200).optional(),
        label: z.string().max(100).optional(),
        includeArchived: z
          .boolean()
          .optional()
          .describe("Also return archived notes (default false)."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(500)
          .optional()
          .describe("Default 50."),
      }),
      readOnly: true,
      run: ({ query, label, includeArchived, limit = 50 }) => {
        const s = notes().load();
        const names = new Map(s.labels.map((l) => [l.id, l.name]));
        const words = (query ?? "")
          .toLocaleLowerCase()
          .split(/\s+/)
          .filter(Boolean);
        return s.notes
          .filter((n) => visible(n) && (includeArchived || !n.archivedAt))
          .filter((n) => {
            const text = (n.title + " " + n.plainText).toLocaleLowerCase();
            return words.every((w) => text.includes(w));
          })
          .filter(
            (n) =>
              !label ||
              n.labelIds.some(
                (l) =>
                  names.get(l)?.toLocaleLowerCase() ===
                  label.toLocaleLowerCase(),
              ),
          )
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .slice(0, limit)
          .map((n) => ({
            id: n.id,
            title: n.title,
            ...(n.pinned ? { pinned: true } : {}),
            ...(n.color !== "default" ? { color: n.color } : {}),
            ...(n.archivedAt ? { archived: true } : {}),
            labels: n.labelIds.map((l) => names.get(l)).filter(Boolean),
            preview: n.plainText.slice(0, 160),
            updatedAt: n.updatedAt,
          }));
      },
    }),
    agentTool({
      name: "notes_get",
      title: "Read a note",
      description:
        "Reads one note in full: title, text as Markdown ([[links]] included), labels, color, pin, state and attachments (names).",
      input: z.object({ noteId: id }),
      readOnly: true,
      run: ({ noteId }) => {
        const s = notes().load();
        const note = s.notes.find((n) => n.id === noteId && !n.isTemplate);
        if (!note) throw new Error("Заметка не найдена.");
        const names = new Map(s.labels.map((l) => [l.id, l.name]));
        return {
          id: note.id,
          title: note.title,
          text: documentToMarkdown(note.document).trim(),
          labels: note.labelIds.map((l) => names.get(l)).filter(Boolean),
          color: note.color,
          pinned: note.pinned,
          state: noteState(note),
          attachments: s.attachments
            .filter((a) => a.noteId === note.id)
            .map((a) => ({ name: a.name, size: a.size, mime: a.mime })),
          createdAt: note.createdAt,
          updatedAt: note.updatedAt,
        };
      },
    }),
  ];
}
