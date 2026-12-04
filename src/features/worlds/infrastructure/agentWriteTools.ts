// Agent tools that change Worlds (MCP): a whole world from a tree of stars
// in one call, branches under a star, links by star title, edits, moves.
// Worlds are archived, never deleted; stars are not deleted by agents.
import { z } from "zod";
import { agentTool, type AgentTool } from "../../../platform/agents/contracts";
import type { WorldsService } from "../application/service";
import {
  addStars,
  changeStar,
  createWorld,
  linkStars,
} from "../application/agentWorlds";
import type { StarPlan } from "../application/agentWorlds";

const id = z.string().min(1).max(100);
const title = z.string().trim().min(1).max(200);
const color = z
  .enum(["violet", "blue", "mint", "amber", "rose"])
  .describe("Star color; branches share their color.");
const text = z
  .string()
  .max(100_000)
  .describe(
    "The star's text, Markdown: paragraphs, # headings, - / 1. lists, > quotes, **bold**, *italic*, [links](https://…), [[card|note|star|design:<id>|Title]] links.",
  );
const star: z.ZodType<StarPlan> = z.lazy(() =>
  z.object({
    title,
    text: text.optional(),
    color: color.optional(),
    children: z.array(star).max(60).optional(),
  }),
);
const links = z
  .array(
    z.object({
      from: z.string().min(1).max(200).describe("Star title or id."),
      to: z.string().min(1).max(200).describe("Star title or id."),
      label: z.string().trim().max(80).optional(),
    }),
  )
  .max(200);

export function worldsWriteTools(worlds: () => WorldsService): AgentTool[] {
  return [
    agentTool({
      name: "worlds_create",
      title: "Create a world from a tree of stars",
      description:
        "Creates a whole world in one step (all or none): the main star (the world's title and `text`), branches and leaves as nested `stars` with Markdown text and colors, and extra links between stars named by title. The stars are then laid out automatically. Star titles should be unique within the world for links. Returns the ids.",
      input: z.object({
        title,
        text: text.optional(),
        stars: z.array(star).max(60).optional(),
        links: links.optional(),
      }),
      readOnly: false,
      changes: "worlds",
      run: (plan) => createWorld(worlds(), plan),
    }),
    agentTool({
      name: "worlds_add_stars",
      title: "Add branches under a star",
      description:
        "Adds stars (with their own children) under an existing star of a world, plus links by title, then lays the world out again. Returns the new ids.",
      input: z.object({
        parentId: id,
        stars: z.array(star).min(1).max(60),
        links: links.optional(),
      }),
      readOnly: false,
      changes: "worlds",
      run: ({ parentId, stars, links: plan }) =>
        addStars(worlds(), parentId, stars, plan),
    }),
    agentTool({
      name: "worlds_update_star",
      title: "Edit or move a star",
      description:
        "Changes a star: title, Markdown text (replaces the old one), color, or `parentId` to move it with its branch under another star of the same world.",
      input: z.object({
        starId: id,
        title: title.optional(),
        text: text.optional(),
        color: color.optional(),
        parentId: id.optional(),
      }),
      readOnly: false,
      changes: "worlds",
      run: ({ starId, ...change }) => changeStar(worlds(), starId, change),
    }),
    agentTool({
      name: "worlds_link",
      title: "Link stars",
      description:
        "Adds extra links between stars of one world (by title or id), with an optional short label such as 'зависит от'. A link that exists already, or one along the tree, is skipped.",
      input: z.object({ worldId: id, links: links.min(1) }),
      readOnly: false,
      changes: "worlds",
      run: ({ worldId, links: plan }) => linkStars(worlds(), worldId, plan),
    }),
    agentTool({
      name: "worlds_update",
      title: "Rename or archive a world",
      description:
        "Renames a world, marks it favorite, or archives it ('delete' for an agent; `archived: false` restores it).",
      input: z.object({
        worldId: id,
        title: title.optional(),
        favorite: z.boolean().optional(),
        archived: z.boolean().optional(),
      }),
      readOnly: false,
      changes: "worlds",
      run: ({ worldId, ...patch }) => {
        worlds().execute({ type: "space.update", id: worldId, ...patch });
        return { ok: true };
      },
    }),
  ];
}
