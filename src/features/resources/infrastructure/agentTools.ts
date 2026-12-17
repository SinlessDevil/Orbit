// Agent tools of Resources (MCP): find items of the library, read one with the
// absolute folders an agent copies from, and change an item's tags and note.
// Copying into a Unity project is the agent's own file work, guided by the
// catalog's instruction and the workspace-resources skill.
import path from "node:path";
import { z } from "zod";
import { agentTool, type AgentTool } from "../../../platform/agents/contracts";
import type { ResourcesService } from "../application/service";
import { SHARED_FOLDER, type ResourcesSnapshot } from "../contracts";

/** Catalogs and how many items each has, for the workspace overview. */
export function resourcesSummary(s: ResourcesSnapshot) {
  return {
    path: s.path,
    catalogs: s.catalogs.map((c) => ({
      id: c.id,
      title: c.title,
      items: c.items.length,
    })),
  };
}

const catalogId = z
  .string()
  .min(1)
  .max(600)
  .describe("Catalog id (its folder).");
const itemId = z
  .string()
  .min(1)
  .max(600)
  .describe("Item id: its folder inside the catalog, with / separators.");

const fields = {
  name: z.string().min(1).max(200).optional(),
  pack: z.string().max(200).optional(),
  pipeline: z.string().max(40).optional().describe("URP, Built-in or HDRP."),
  duration: z.number().min(0).max(3600).nullable().optional(),
  loop: z.boolean().nullable().optional(),
  ui: z.boolean().optional().describe("Made for a Canvas (UI)."),
  movesByScript: z
    .boolean()
    .optional()
    .describe("A script moves it (projectiles); the preview stands still."),
  tags: z.array(z.string().min(1).max(60)).max(50).optional(),
  note: z.string().max(5000).optional(),
};

export function resourcesAgentTools(
  resources: () => ResourcesService,
): AgentTool[] {
  return [
    agentTool({
      name: "resources_list",
      title: "List library items",
      description:
        "Lists the items of the Resources library (reusable assets such as Unity VFX, one folder each with a manifest.json): catalog, id, name, pack, tags, pipeline, loop, ui, whether it has a preview. Filter by catalog and by words found in the name, pack or tags. Reads the library folder anew, so items laid out on disk since are included. Returns { total, items, truncated }: total counts every match; when truncated is true only the first limit (default 300) are listed, so narrow the query or pass a larger limit.",
      input: z.object({
        catalogId: catalogId.optional(),
        query: z
          .string()
          .max(200)
          .optional()
          .describe("Words that must all appear in the name, pack or tags."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(2000)
          .optional()
          .describe("How many matches to list (default 300)."),
      }),
      readOnly: true,
      run: async ({ catalogId: only, query, limit }) => {
        const words = (query ?? "")
          .toLocaleLowerCase()
          .split(/\s+/)
          .filter(Boolean);
        const matches = [];
        for (const c of (await resources().load()).catalogs) {
          if (only && c.id !== only) continue;
          for (const i of c.items) {
            const hay = [i.name, i.pack ?? "", ...i.tags]
              .join(" ")
              .toLocaleLowerCase();
            if (!words.every((w) => hay.includes(w))) continue;
            matches.push({
              catalogId: c.id,
              id: i.id,
              name: i.name,
              ...(i.pack ? { pack: i.pack } : {}),
              tags: i.tags,
              ...(i.pipeline ? { pipeline: i.pipeline } : {}),
              ...(i.loop !== undefined ? { loop: i.loop } : {}),
              ...(i.ui ? { ui: true } : {}),
              hasPreview: Boolean(i.preview || i.poster),
            });
          }
        }
        const shown = limit ?? 300;
        return {
          total: matches.length,
          items: matches.slice(0, shown),
          truncated: matches.length > shown,
        };
      },
    }),
    agentTool({
      name: "resources_get",
      title: "Read a library item",
      description:
        "Reads one library item as it is on disk now: its manifest data, its files (own files relative to the item folder, shared ones relative to the catalog's _Shared folder, with Unity GUIDs when known), the shaders its materials use when the manifest lists them (source builtin: nothing to copy; file: in the files list; package: the project needs that package) and the absolute folders to copy from, plus the catalog's instruction. Copy only the files listed, never the whole _Shared folder. To put an item into a Unity project, follow the instruction and the workspace-resources guide.",
      input: z.object({ catalogId, itemId }),
      readOnly: true,
      run: async ({ catalogId, itemId }) => {
        const { catalog, item, folder, catalogFolder, instruction } =
          await resources().read(catalogId, itemId);
        return {
          catalog: { id: catalog.id, title: catalog.title },
          item: {
            ...item,
            preview: item.preview ? true : false,
            poster: item.poster ? true : false,
            variants: item.variants.map((v) => ({
              name: v.name,
              ...(v.prefab ? { prefab: v.prefab } : {}),
            })),
          },
          folder,
          sharedFolder: path.join(catalogFolder, SHARED_FOLDER),
          instruction,
        };
      },
    }),
    agentTool({
      name: "resources_update",
      title: "Change a library item",
      description:
        "Changes fields of a library item, written into its manifest.json (other fields stay): name, pack, pipeline, duration, loop, ui, movesByScript, tags (replaces them all), note. An empty text or null clears a field.",
      input: z.object({ catalogId, itemId, ...fields }),
      readOnly: false,
      changes: "resources",
      run: async ({ catalogId, itemId, ...patch }) => {
        await resources().execute({
          type: "item.update",
          catalogId,
          itemId,
          ...patch,
        });
        return { ok: true };
      },
    }),
    agentTool({
      name: "resources_add",
      title: "Add a library item from files",
      description:
        "Adds an item to a catalog from files on this computer (absolute paths): the content of an asset folder is copied with its .meta files, a preview (GIF, WebM, MP4 or picture) and a still poster for the grid; the manifest is written from the copied files with their Unity GUIDs. The folder becomes <catalog>/<pack>/<name>. Use it to lay out effects instead of writing manifests by hand.",
      input: z.object({
        catalogId,
        ...fields,
        name: z.string().min(1).max(200),
        assets: z
          .string()
          .max(1000)
          .optional()
          .describe(
            "Absolute path of a folder whose content is the item's files.",
          ),
        preview: z
          .string()
          .max(1000)
          .optional()
          .describe(
            "Absolute path of the preview: .gif, .webm, .mp4, .png, .jpg, .webp.",
          ),
        poster: z
          .string()
          .max(1000)
          .optional()
          .describe(
            "Absolute path of a still picture for the grid: .png, .jpg, .webp.",
          ),
      }),
      readOnly: false,
      changes: "resources",
      run: async (input) => {
        const { itemId } = await resources().createItem(input);
        return { catalogId: input.catalogId, itemId };
      },
    }),
  ];
}
