// Agent tools that change Worlds (MCP): a whole world from a tree of stars
// in one call, branches under a star, links by star title, edits, moves,
// images attached to a star, detached from it, a star's cover. Worlds are
// archived, never deleted; stars are not deleted by agents.
import fs from "node:fs";
import path from "node:path";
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
import {
  removeStarFiles,
  setStarCover,
  starFiles,
} from "../application/agentStarFiles";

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
/** Levels of stars one plan may hold, and stars in all: an agent cannot make
 *  the check recurse without end or the layout run for minutes. */
export const MAX_PLAN_DEPTH = 12,
  MAX_PLAN_STARS = 1000;
const TOO_DEEP = "Слишком глубокое дерево звёзд: не больше 12 уровней.",
  TOO_MANY = "Слишком много звёзд за один вызов: не больше 1000.";
// Built level by level from the deepest (no z.lazy), so checking a plan
// never goes deeper than MAX_PLAN_DEPTH, whatever an agent sends.
let star: z.ZodType<StarPlan> = z.object({
  title,
  text: text.optional(),
  color: color.optional(),
  children: z.array(z.unknown()).max(0, TOO_DEEP).optional(),
}) as z.ZodType<StarPlan>;
for (let level = 1; level < MAX_PLAN_DEPTH; level++)
  star = z.object({
    title,
    text: text.optional(),
    color: color.optional(),
    children: z.array(star).max(60).optional(),
  });
/** Stars of a plan in all, counted without recursion. */
function starCount(stars: readonly StarPlan[]) {
  let count = 0;
  const pending = [...stars];
  while (pending.length) {
    count++;
    pending.push(...(pending.pop()!.children ?? []));
  }
  return count;
}
const stars = (min: number) =>
  z
    .array(star)
    .min(min)
    .max(60)
    .refine((list) => starCount(list) <= MAX_PLAN_STARS, TOO_MANY);
const links = z
  .array(
    z.object({
      from: z.string().min(1).max(200).describe("Star title or id."),
      to: z.string().min(1).max(200).describe("Star title or id."),
      label: z.string().trim().max(80).optional(),
    }),
  )
  .max(200);

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);
/** Local images by absolute path, checked before anything is copied. */
function checkImages(paths: readonly string[]) {
  for (const file of paths) {
    if (!path.isAbsolute(file))
      throw new Error("Нужен абсолютный путь к изображению: " + file);
    if (!IMAGE_EXTENSIONS.has(path.extname(file).toLowerCase()))
      throw new Error("Нужен файл PNG, JPEG, WEBP или GIF: " + file);
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile())
      throw new Error("Файл не найден: " + file);
  }
}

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
        stars: stars(0).optional(),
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
        stars: stars(1),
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
      name: "worlds_attach_images",
      title: "Attach images to a star",
      description:
        "Copies images from this computer (absolute paths to PNG, JPEG, WEBP or GIF; the originals stay) and attaches them to a star, as the star's files. In 3D they float around the star (the first eight, cover first) and the star's panel lists them. The first new image becomes the cover when the star has none, unless `cover` is false. Returns the star's files with their ids.",
      input: z.object({
        starId: id,
        paths: z
          .array(z.string().min(3).max(1000))
          .min(1)
          .max(30)
          .describe("Absolute paths to images."),
        cover: z
          .boolean()
          .optional()
          .describe("Make the first new image the cover (default: if none)."),
      }),
      readOnly: false,
      changes: "worlds",
      run: async ({ starId, paths, cover }) => {
        checkImages(paths);
        const before = new Set(
          worlds()
            .load()
            .attachments.map((a) => a.id),
        );
        const state = await worlds().importFiles(starId, paths);
        const added = state.attachments.filter(
          (a) => a.nodeId === starId && !before.has(a.id),
        );
        const star = state.nodes.find((n) => n.id === starId);
        if (added[0] && (cover === true || (cover !== false && !star?.coverId)))
          worlds().execute({
            type: "attachment.cover",
            nodeId: starId,
            attachmentId: added[0].id,
          });
        return starFiles(worlds().load(), starId);
      },
    }),
    agentTool({
      name: "worlds_remove_files",
      title: "Detach files from a star",
      description:
        "Detaches files (images or documents) from a star, all or none, like the star panel's Remove button: the star stops showing them; the originals on this computer are not touched. Every id must be one of the star's files: read them with `worlds_get { withFiles: true }` or from `worlds_attach_images`. A removed cover leaves the star without one. Returns the star's remaining files.",
      input: z.object({
        starId: id,
        attachmentIds: z
          .array(id)
          .min(1)
          .max(60)
          .describe("Ids of the star's files to detach."),
      }),
      readOnly: false,
      changes: "worlds",
      run: ({ starId, attachmentIds }) =>
        removeStarFiles(worlds(), starId, attachmentIds),
    }),
    agentTool({
      name: "worlds_set_cover",
      title: "Choose a star's cover",
      description:
        "Makes one of the star's images its cover (shown first around the star and in the document), or removes the cover with `attachmentId: null`. Returns the star's files.",
      input: z.object({
        starId: id,
        attachmentId: id
          .nullable()
          .describe("One of the star's images, or null for no cover."),
      }),
      readOnly: false,
      changes: "worlds",
      run: ({ starId, attachmentId }) =>
        setStarCover(worlds(), starId, attachmentId),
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
