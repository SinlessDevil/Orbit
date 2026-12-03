// Public Tasks command contract shared by renderer (types) and main (validation).
// Every command name maps to one zod schema; main parses input with it, and the
// renderer gets compile-time checking of names and payloads from the same source.
import { z } from "zod";
import { linkedDocument } from "../../platform/links/document";
import { LABEL_COLORS } from "./model";

const id = z.string().uuid();
const title = z
  .string()
  .trim()
  .min(1, "Название не может быть пустым")
  .max(200);
const bool = z.boolean();
const index = z.number().int().nonnegative();
const itemTitle = z.string().trim().min(1).max(2000);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (s) =>
      !Number.isNaN(Date.parse(s)) &&
      new Date(s).toISOString().slice(0, 10) === s,
  )
  .nullable();

/** The app's left column: its width range and default, in CSS pixels. */
export const SIDEBAR_WIDTH = { min: 200, max: 420, default: 272 } as const;

export const tasksCommandSchemas = {
  "board.create": z.object({ title }).strict(),
  "board.update": z
    .object({
      id,
      title: title.optional(),
      favorite: bool.optional(),
      archived: bool.optional(),
    })
    .strict(),
  "list.create": z.object({ boardId: id, title }).strict(),
  "list.update": z
    .object({ id, title: title.optional(), archived: bool.optional() })
    .strict(),
  "list.move": z.object({ id, index }).strict(),
  "card.create": z.object({ listId: id, title }).strict(),
  "card.update": z
    .object({
      id,
      title: title.optional(),
      description: linkedDocument.optional(),
      done: bool.optional(),
      archived: bool.optional(),
      due: date.optional(),
      isTemplate: bool.optional(),
    })
    .strict(),
  "card.move": z.object({ id, listId: id, index }).strict(),
  "card.copy": z
    .object({
      id,
      listId: id,
      asTemplate: bool.default(false),
      title: title.optional(),
    })
    .strict(),
  "card.delete": z.object({ id }).strict(),
  "checklist.create": z.object({ cardId: id, title }).strict(),
  "checklist.update": z.object({ id, title }).strict(),
  "checklist.delete": z.object({ id }).strict(),
  "item.create": z.object({ checklistId: id, title: itemTitle }).strict(),
  "item.update": z
    .object({ id, title: itemTitle.optional(), done: bool.optional() })
    .strict(),
  "item.move": z.object({ id, index, checklistId: id.optional() }).strict(),
  "item.delete": z.object({ id }).strict(),
  "label.create": z
    .object({ boardId: id, title, color: z.enum(LABEL_COLORS) })
    .strict(),
  "label.delete": z.object({ id }).strict(),
  "card.label": z.object({ cardId: id, labelId: id, enabled: bool }).strict(),
  "comment.add": z
    .object({ cardId: id, text: z.string().trim().min(1).max(100000) })
    .strict(),
  "comment.delete": z.object({ id }).strict(),
  "attachment.remove": z.object({ id }).strict(),
  "attachment.cover": z
    .object({ cardId: id, attachmentId: id.nullable() })
    .strict(),
  /** The archive for good: archived boards, lists and cards. */
  "archive.purge": z.object({}).strict(),
  /** Every board with everything on it (Settings, delete all tasks). */
  "data.clear": z.object({}).strict(),
  "settings.update": z
    .object({
      showWelcome: bool.optional(),
      /** Width of the app's left column, dragged by the user. */
      sidebarWidth: z
        .number()
        .int()
        .min(SIDEBAR_WIDTH.min)
        .max(SIDEBAR_WIDTH.max)
        .optional(),
      language: z.enum(["ru", "en"]).optional(),
      lastBoardId: id.nullable().optional(),
    })
    .strict(),
} as const;

export type TasksCommandName = keyof typeof tasksCommandSchemas;
/** What a caller sends (defaults may be omitted). */
export type TasksCommandInput<K extends TasksCommandName> = z.input<
  (typeof tasksCommandSchemas)[K]
>;
/** What a handler receives after validation. */
export type TasksCommand<K extends TasksCommandName> = z.output<
  (typeof tasksCommandSchemas)[K]
>;

export function isTasksCommandName(value: unknown): value is TasksCommandName {
  return typeof value === "string" && Object.hasOwn(tasksCommandSchemas, value);
}

export function parseTasksCommand<K extends TasksCommandName>(
  name: K,
  input: unknown,
): TasksCommand<K> {
  return tasksCommandSchemas[name].parse(input) as TasksCommand<K>;
}

export const cardIdSchema = id;
