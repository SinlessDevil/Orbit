// Agent tools that read and change the layers of a design (MCP), through the
// bundled editor's own tools (layer tree, properties, text, fills, layout,
// components, export…): the window opens the design and
// runs the calls (editorAgent.ts); edits are kept as a new version, so the
// design's history can undo them.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { agentTool, type AgentTool } from "../../../platform/agents/contracts";
import type { DesignEditorCall } from "../contracts";
import type { DesignEditorAgent, EditorToolInfo } from "./editorAgent";

const MAX_IMAGE = 30 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const call = z.object({
  tool: z.string().min(1).max(80).describe("Editor tool name."),
  args: z
    .record(z.string(), z.unknown())
    .default({})
    .describe("The tool's arguments, as design_editor_tools describes them."),
});
const calls = z.array(call).min(1).max(200);
const designId = z.string().min(1).max(100);

/** An image file on this computer as the editor takes it (a data URL). */
function imageData(file: unknown) {
  if (typeof file !== "string" || !path.isAbsolute(file))
    throw new Error("image_path: нужен абсолютный путь к изображению.");
  const type = IMAGE_TYPES[path.extname(file).toLowerCase()];
  if (!type) throw new Error("image_path: нужен файл PNG, JPEG или WEBP.");
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile()) throw new Error("image_path: файл не найден.");
  if (stat.size > MAX_IMAGE)
    throw new Error("image_path: изображение больше 30 МБ.");
  return "data:" + type + ";base64," + fs.readFileSync(file).toString("base64");
}

/** Checks each call's tool and turns `image_path` into the image's data. */
export function prepareCalls(
  input: z.infer<typeof calls>,
  tools: EditorToolInfo[],
  readOnly: boolean,
): { calls: DesignEditorCall[]; mutates: boolean } {
  const byName = new Map(tools.map((t) => [t.name, t]));
  let mutates = false;
  const prepared = input.map(({ tool, args }) => {
    const info = byName.get(tool);
    if (!info)
      throw new Error(
        "Неизвестный инструмент редактора: " +
          tool +
          ". Список: design_editor_tools.",
      );
    if (readOnly && info.mutates)
      throw new Error(
        tool + " меняет макет: для правок используйте design_edit.",
      );
    mutates ||= info.mutates;
    if ("image_path" in args) {
      const { image_path: file, ...rest } = args;
      return { tool, args: { ...rest, image_data: imageData(file) } };
    }
    return { tool, args };
  });
  return { calls: prepared, mutates };
}

export function designEditorTools(
  agent: () => DesignEditorAgent,
  tools: () => EditorToolInfo[],
): AgentTool[] {
  return [
    agentTool({
      name: "design_editor_tools",
      title: "List the design editor's tools",
      description:
        "Lists the tools of the bundled design editor that design_inspect and design_edit run on a design's layers: name, whether it changes the design, what it does. Give `tools` (names) to get their argument schemas.",
      input: z.object({
        tools: z
          .array(z.string().min(1).max(80))
          .max(40)
          .optional()
          .describe("Tool names to return with their argument schemas."),
      }),
      readOnly: true,
      run: ({ tools: names }) => {
        const all = tools();
        if (!names?.length)
          return all.map((t) => ({
            name: t.name,
            changes: t.mutates,
            description: t.description,
          }));
        return names.map((name) => {
          const t = all.find((x) => x.name === name);
          if (!t) throw new Error("Неизвестный инструмент редактора: " + name);
          return t;
        });
      },
    }),
    agentTool({
      name: "design_inspect",
      title: "Read a design's layers",
      description:
        "Reads a design's layers with the editor's reading tools (get_page_tree, find_nodes, get_node, get_jsx, list_pages, export_image…), run in order on the design's current page. The app opens the design in its Design section to do it. Returns each call's result.",
      input: z.object({ designId, calls }),
      readOnly: true,
      run: ({ designId: id, calls: input }) =>
        agent().run(id, prepareCalls(input, tools(), true).calls, false),
    }),
    agentTool({
      name: "design_edit",
      title: "Change a design's layers",
      description:
        "Changes a design's layers with the editor's tools, run in order on the design's current page: update_node (position, size, visibility, name, text, font), set_text, set_fill, set_image_fill (`image_path`: an absolute path to a PNG/JPEG/WEBP instead of `image_data`), create_shape, clone_nodes, delete_nodes, set_layout, group_nodes and the rest of design_editor_tools. The app opens the design, applies the calls and keeps the result as a new version of the design (its history restores the previous one). Returns each call's result; on an error, calls after it do not run and nothing is kept.",
      input: z.object({ designId, calls }),
      readOnly: false,
      run: async ({ designId: id, calls: input }) => {
        const prepared = prepareCalls(input, tools(), false);
        return agent().run(id, prepared.calls, prepared.mutates);
      },
    }),
  ];
}
