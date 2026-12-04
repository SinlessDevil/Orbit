// Agent tools that change Tasks (MCP). Whole plans go in one call and one
// transaction (agentPlans.ts); small edits map to single Tasks commands.
// "Delete" is archive: nothing is removed for good here. Ids come from the
// read tools; texts are Markdown.
import { z } from "zod";
import { agentTool, type AgentTool } from "../../../platform/agents/contracts";
import type { TasksService } from "../application/TasksService";
import {
  addCardsFromPlan,
  changeCard,
  createBoardFromPlan,
  createListFromPlan,
} from "../application/agentPlans";
import { LABEL_COLORS } from "../model";

const id = z.string().min(1).max(100);
const title = z.string().trim().min(1).max(200);
const due = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .describe("Due date YYYY-MM-DD, or null to clear it.");
const markdown = z
  .string()
  .max(100_000)
  .describe(
    "Markdown: paragraphs, # headings, - / 1. lists, > quotes, ``` code, **bold**, *italic*, `code`, [links](https://…).",
  );
const checklist = z.object({
  title,
  items: z
    .array(
      z.union([
        z.string().trim().min(1).max(2000),
        z.object({
          title: z.string().trim().min(1).max(2000),
          done: z.boolean().optional(),
        }),
      ]),
    )
    .max(200),
});
const card = z.object({
  title,
  description: markdown.optional(),
  done: z.boolean().optional(),
  due: due.optional(),
  labels: z
    .array(z.string().trim().min(1).max(200))
    .max(20)
    .optional()
    .describe("Label names; a missing one is made on the board."),
  checklists: z.array(checklist).max(20).optional(),
});
const list = z.object({ title, cards: z.array(card).max(300).optional() });

export function tasksWriteTools(tasks: () => TasksService): AgentTool[] {
  const apply = (operation: string, input: unknown) =>
    tasks().apply(operation, input);
  return [
    agentTool({
      name: "tasks_create_board",
      title: "Create a board from a plan",
      description:
        "Creates a whole board in one step: lists in order, each with its cards (title, Markdown description, due date, labels by name, checklists with items). All of it is created or nothing is. Without lists the board gets the app's three starter lists. Returns the new ids.",
      input: z.object({
        title,
        lists: z.array(list).max(50).optional(),
        labels: z
          .array(z.object({ title, color: z.enum(LABEL_COLORS).optional() }))
          .max(30)
          .optional()
          .describe(
            `Labels to make first, with colors: ${LABEL_COLORS.join(", ")}.`,
          ),
      }),
      readOnly: false,
      changes: "tasks",
      run: (plan) => createBoardFromPlan(tasks(), plan),
    }),
    agentTool({
      name: "tasks_create_list",
      title: "Add a list with cards",
      description:
        "Adds a list at the end of a board, with its cards, in one step. Returns the new ids.",
      input: z.object({
        boardId: id,
        title,
        cards: z.array(card).max(300).optional(),
      }),
      readOnly: false,
      changes: "tasks",
      run: ({ boardId, ...plan }) => createListFromPlan(tasks(), boardId, plan),
    }),
    agentTool({
      name: "tasks_add_cards",
      title: "Add cards to a list",
      description:
        "Adds cards to the end of a list, in order, in one step (same card fields as tasks_create_board). Returns the new card ids.",
      input: z.object({ listId: id, cards: z.array(card).min(1).max(300) }),
      readOnly: false,
      changes: "tasks",
      run: ({ listId, cards }) => ({
        cards: addCardsFromPlan(tasks(), listId, cards),
      }),
    }),
    agentTool({
      name: "tasks_update_card",
      title: "Edit a card",
      description:
        "Changes a card: title, Markdown description (replaces the old one), done, due date, labels to add or remove by name. Only the given fields change.",
      input: z.object({
        cardId: id,
        title: title.optional(),
        description: markdown.optional(),
        done: z.boolean().optional(),
        due: due.optional(),
        addLabels: z
          .array(z.string().trim().min(1).max(200))
          .max(20)
          .optional(),
        removeLabels: z
          .array(z.string().trim().min(1).max(200))
          .max(20)
          .optional(),
      }),
      readOnly: false,
      changes: "tasks",
      run: ({ cardId, ...change }) => {
        changeCard(tasks(), cardId, change);
        return { ok: true };
      },
    }),
    agentTool({
      name: "tasks_move_card",
      title: "Move a card",
      description:
        "Moves a card to a list (the same or another on its board) at a position (0 = top; omit for the end).",
      input: z.object({
        cardId: id,
        listId: id,
        index: z.number().int().min(0).optional(),
      }),
      readOnly: false,
      changes: "tasks",
      run: ({ cardId, listId, index }) => {
        const count = tasks()
          .snapshot()
          .cards.filter(
            (c) => c.listId === listId && c.id !== cardId && !c.archived,
          ).length;
        apply("card.move", {
          id: cardId,
          listId,
          index: Math.min(index ?? count, count),
        });
        return { ok: true };
      },
    }),
    agentTool({
      name: "tasks_add_checklist",
      title: "Add a checklist",
      description: "Adds a checklist with items to a card.",
      input: z.object({ cardId: id, ...checklist.shape }),
      readOnly: false,
      changes: "tasks",
      run: ({ cardId, title, items }) =>
        tasks().batch((run) => {
          const checklistId = run("checklist.create", { cardId, title })[0];
          for (const item of items) {
            const value = typeof item === "string" ? { title: item } : item;
            const itemId = run("item.create", {
              checklistId,
              title: value.title,
            })[0];
            if (value.done) run("item.update", { id: itemId, done: true });
          }
          return { checklistId };
        }),
    }),
    agentTool({
      name: "tasks_update_items",
      title: "Tick or rename checklist items",
      description:
        "Ticks, unticks or renames checklist items by id (ids from tasks_get_card), several at once.",
      input: z.object({
        items: z
          .array(
            z.object({
              id,
              done: z.boolean().optional(),
              title: z.string().trim().min(1).max(2000).optional(),
            }),
          )
          .min(1)
          .max(200),
      }),
      readOnly: false,
      changes: "tasks",
      run: ({ items }) =>
        tasks().batch((run) => {
          for (const { id: itemId, ...patch } of items)
            run("item.update", { id: itemId, ...patch });
          return { ok: true };
        }),
    }),
    agentTool({
      name: "tasks_rename",
      title: "Rename a board or list",
      description:
        "Renames a board or a list; a board can also be marked favorite, a list moved to a position (0 = first).",
      input: z.object({
        target: z.enum(["board", "list"]),
        id,
        title: title.optional(),
        favorite: z.boolean().optional().describe("Boards only."),
        index: z.number().int().min(0).optional().describe("Lists only."),
      }),
      readOnly: false,
      changes: "tasks",
      run: ({ target, id: itemId, title, favorite, index }) =>
        tasks().batch((run) => {
          if (target === "board") {
            if (title !== undefined || favorite !== undefined)
              run("board.update", { id: itemId, title, favorite });
          } else {
            if (title !== undefined) run("list.update", { id: itemId, title });
            if (index !== undefined) run("list.move", { id: itemId, index });
          }
          return { ok: true };
        }),
    }),
    agentTool({
      name: "tasks_archive",
      title: "Archive (delete) a card, list or board",
      description:
        "What 'delete' means for an agent: moves a card, list or board to the archive, where the user can restore it. `restore: true` brings it back. Nothing is removed for good.",
      input: z.object({
        target: z.enum(["card", "list", "board"]),
        id,
        restore: z.boolean().optional(),
      }),
      readOnly: false,
      changes: "tasks",
      run: ({ target, id: itemId, restore }) => {
        apply(target + ".update", { id: itemId, archived: !restore });
        return { ok: true, archived: !restore };
      },
    }),
    agentTool({
      name: "tasks_add_comment",
      title: "Comment on a card",
      description:
        "Adds a comment to a card (a note about progress, a decision).",
      input: z.object({
        cardId: id,
        text: z.string().trim().min(1).max(100_000),
      }),
      readOnly: false,
      changes: "tasks",
      run: ({ cardId, text }) => {
        apply("comment.add", { cardId, text });
        return { ok: true };
      },
    }),
  ];
}
