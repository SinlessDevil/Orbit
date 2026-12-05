// Agent tools of Worlds (MCP): reading worlds as trees of stars with their
// cross links. A star's text is Markdown made from its Tiptap document.
// Changes go through the Worlds commands, like the interface's
// (agentWriteTools.ts).
import { z } from "zod";
import { agentTool, type AgentTool } from "../../../platform/agents/contracts";
import { documentToMarkdown } from "../../../platform/text/markdown";
import type { WorldsService } from "../application/service";
import type { IdeaNode, WorldSnapshot } from "../contracts";
import { starFiles, type StarFile } from "../application/agentStarFiles";

const id = z.string().min(1).max(100);

/** Worlds with their sizes, for the workspace overview. */
export function worldsSummary(s: WorldSnapshot) {
  return s.spaces
    .filter((w) => !w.archived)
    .map((w) => ({
      id: w.id,
      title: w.title,
      ...(w.favorite ? { favorite: true } : {}),
      stars: s.nodes.filter((n) => n.spaceId === w.id).length,
    }));
}

interface StarView {
  id: string;
  title: string;
  color: IdeaNode["color"];
  text?: string;
  attachments?: number;
  files?: StarFile[];
  children: StarView[];
}

export function worldsAgentTools(worlds: () => WorldsService): AgentTool[] {
  return [
    agentTool({
      name: "worlds_list",
      title: "List worlds",
      description:
        "Lists the worlds (constellations of ideas): id, title, number of stars. Start here to find a world's id.",
      input: z.object({
        includeArchived: z
          .boolean()
          .optional()
          .describe("Also return archived worlds (default false)."),
      }),
      readOnly: true,
      run: ({ includeArchived }) => {
        const s = worlds().load();
        if (!includeArchived) return worldsSummary(s);
        return s.spaces.map((w) => ({
          id: w.id,
          title: w.title,
          archived: w.archived,
          stars: s.nodes.filter((n) => n.spaceId === w.id).length,
        }));
      },
    }),
    agentTool({
      name: "worlds_get",
      title: "Read a world",
      description:
        "Reads one world as a tree: the main star (root) with its branches and leaves, each with id, title, color, text (Markdown) and number of files, plus the extra links between stars (from, to, label). With `withFiles` each star lists its files (id, name, type, cover) for `worlds_remove_files` and `worlds_set_cover`.",
      input: z.object({
        worldId: id,
        withText: z
          .boolean()
          .optional()
          .describe("Include each star's text (default true)."),
        withFiles: z
          .boolean()
          .optional()
          .describe("List each star's files with their ids (default false)."),
      }),
      readOnly: true,
      run: ({ worldId, withText = true, withFiles = false }) => {
        const s = worlds().load();
        const world = s.spaces.find((w) => w.id === worldId);
        if (!world) throw new Error("Мир не найден.");
        const nodes = s.nodes.filter((n) => n.spaceId === world.id);
        const children = new Map<string, IdeaNode[]>();
        for (const n of nodes)
          if (n.parentId)
            children.set(n.parentId, [...(children.get(n.parentId) ?? []), n]);
        const view = (n: IdeaNode): StarView => {
          const text = withText ? documentToMarkdown(n.document).trim() : "";
          const files = withFiles ? starFiles(s, n.id).files : [];
          const count = s.attachments.filter((a) => a.nodeId === n.id).length;
          return {
            id: n.id,
            title: n.title,
            color: n.color,
            ...(text ? { text } : {}),
            ...(count ? { attachments: count } : {}),
            ...(files.length ? { files } : {}),
            children: (children.get(n.id) ?? [])
              .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
              .map(view),
          };
        };
        const root = nodes.find((n) => n.id === world.rootId);
        if (!root) throw new Error("Мир не найден.");
        const titles = new Map(nodes.map((n) => [n.id, n.title]));
        return {
          id: world.id,
          title: world.title,
          archived: world.archived,
          root: view(root),
          links: s.links
            .filter((l) => l.spaceId === world.id)
            .map((l) => ({
              id: l.id,
              from: { id: l.sourceId, title: titles.get(l.sourceId) },
              to: { id: l.targetId, title: titles.get(l.targetId) },
              ...(l.label ? { label: l.label } : {}),
            })),
        };
      },
    }),
  ];
}
