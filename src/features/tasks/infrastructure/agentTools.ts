// Agent tools of Tasks (MCP): reading boards, lists and cards in a compact
// shape. Descriptions are Markdown made from the Tiptap documents. Changes
// will go through the Tasks commands, like the interface's.
import { z } from "zod";
import { agentTool, type AgentTool } from "../../../platform/agents/contracts";
import { documentToMarkdown } from "../../../platform/text/markdown";
import type { TasksService } from "../application/TasksService";
import type { Card, Snapshot } from "../model";

const byPosition = (a: { position: number }, b: { position: number }) =>
  a.position - b.position;
const id = z.string().min(1).max(100);
const includeArchived = z
  .boolean()
  .optional()
  .describe("Also return archived items (default false).");

function cardView(s: Snapshot, card: Card, full: boolean) {
  const labels = new Map(s.labels.map((l) => [l.id, l]));
  const checklists = s.checklists
    .filter((c) => c.cardId === card.id)
    .sort(byPosition)
    .map((c) => {
      const items = s.items
        .filter((i) => i.checklistId === c.id)
        .sort(byPosition);
      return full
        ? {
            id: c.id,
            title: c.title,
            items: items.map((i) => ({
              id: i.id,
              title: i.title,
              done: i.done,
            })),
          }
        : {
            title: c.title,
            done: items.filter((i) => i.done).length,
            total: items.length,
          };
    });
  const base = {
    id: card.id,
    title: card.title,
    done: card.done,
    ...(card.due ? { due: card.due } : {}),
    ...(card.archived ? { archived: true } : {}),
    ...(card.isTemplate ? { template: true } : {}),
    labels: s.cardLabels
      .filter((cl) => cl.cardId === card.id)
      .map(
        (cl) => labels.get(cl.labelId)?.title || labels.get(cl.labelId)?.color,
      )
      .filter(Boolean),
    checklists,
  };
  if (!full)
    return {
      ...base,
      hasDescription:
        card.description !== "" &&
        documentToMarkdown(card.description).trim() !== "",
      attachments: s.attachments.filter((a) => a.cardId === card.id).length,
    };
  return {
    ...base,
    description: documentToMarkdown(card.description).trim(),
    attachments: s.attachments
      .filter((a) => a.cardId === card.id)
      .map((a) => ({ name: a.name, size: a.size, mime: a.mime })),
    comments: s.comments
      .filter((c) => c.cardId === card.id)
      .map((c) => ({ text: c.text, at: c.createdAt })),
    createdAt: card.createdAt,
    updatedAt: card.updatedAt,
  };
}

/** Boards with their sizes, for the workspace overview. */
export function tasksSummary(s: Snapshot) {
  return s.boards
    .filter((b) => !b.archived)
    .map((b) => {
      const lists = new Set(
        s.lists
          .filter((l) => l.boardId === b.id && !l.archived)
          .map((l) => l.id),
      );
      const cards = s.cards.filter(
        (c) => lists.has(c.listId) && !c.archived && !c.isTemplate,
      );
      return {
        id: b.id,
        title: b.title,
        ...(b.favorite ? { favorite: true } : {}),
        lists: lists.size,
        cards: cards.length,
        done: cards.filter((c) => c.done).length,
      };
    });
}

export function tasksAgentTools(tasks: () => TasksService): AgentTool[] {
  return [
    agentTool({
      name: "tasks_list_boards",
      title: "List boards",
      description:
        "Lists the Tasks boards (Kanban): id, title, number of lists and cards, how many are done. Start here to find a board's id.",
      input: z.object({ includeArchived }),
      readOnly: true,
      run: ({ includeArchived }) => {
        const s = tasks().snapshot();
        if (!includeArchived) return tasksSummary(s);
        return s.boards.map((b) => ({
          id: b.id,
          title: b.title,
          archived: b.archived,
          favorite: b.favorite,
        }));
      },
    }),
    agentTool({
      name: "tasks_get_board",
      title: "Read a board",
      description:
        "Reads one board: its lists in order, each with its cards in order (title, done, due date, labels, checklist progress). Use tasks_get_card for a card's description, checklist items and comments.",
      input: z.object({ boardId: id, includeArchived }),
      readOnly: true,
      run: ({ boardId, includeArchived }) => {
        const s = tasks().snapshot();
        const board = s.boards.find((b) => b.id === boardId);
        if (!board) throw new Error("Доска не найдена.");
        return {
          id: board.id,
          title: board.title,
          archived: board.archived,
          labels: s.labels
            .filter((l) => l.boardId === board.id)
            .map((l) => ({ id: l.id, title: l.title, color: l.color })),
          lists: s.lists
            .filter(
              (l) => l.boardId === board.id && (includeArchived || !l.archived),
            )
            .sort(byPosition)
            .map((l) => ({
              id: l.id,
              title: l.title,
              ...(l.archived ? { archived: true } : {}),
              cards: s.cards
                .filter(
                  (c) =>
                    c.listId === l.id &&
                    !c.isTemplate &&
                    (includeArchived || !c.archived),
                )
                .sort(byPosition)
                .map((c) => cardView(s, c, false)),
            })),
        };
      },
    }),
    agentTool({
      name: "tasks_get_card",
      title: "Read a card",
      description:
        "Reads one card in full: description as Markdown, checklists with their items, labels, attachments (names) and comments.",
      input: z.object({ cardId: id }),
      readOnly: true,
      run: ({ cardId }) => {
        const s = tasks().snapshot();
        const card = s.cards.find((c) => c.id === cardId);
        if (!card) throw new Error("Карточка не найдена.");
        const list = s.lists.find((l) => l.id === card.listId);
        return {
          ...cardView(s, card, true),
          list: list && { id: list.id, title: list.title },
          boardId: list?.boardId,
        };
      },
    }),
  ];
}
