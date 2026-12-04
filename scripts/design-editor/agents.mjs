// Agents (MCP) on a design's layers: the embed protocol gets a `tool` method
// that runs one of the editor's own automation tools (the ones its MCP server
// offers: layer tree, properties, text, fills, layout, components…) on the open document. MyWorkspace calls it from the
// page (designFrame.ts) when an agent asks; the frame still gets no bridge
// and no network. The tools' list is written by the build (agent-tools.json).

/** Tools the frame cannot run: two reach the internet, which it has no
 *  access to; eval, and render and replace_node (their JSX is compiled to a
 *  function), run code from a string, which its CSP refuses (no
 *  'unsafe-eval'; the frame's isolation stays as it is). */
export const OFFLINE_SKIPPED = [
  "search_stock_photos",
  "search_web",
  "eval",
  "render",
  "replace_node",
];

export function applyAgents(ed) {
  ed.change("embed protocol: tool method");
  ed.edit("packages/embed/src/protocol.ts", [
    [
      "  /** The open document as a `.fig` file, which the frame then counts as saved, as a download. */\n",
      "  /** MyWorkspace: runs one of the editor's tools on the open document (agents). */\n" +
        "  tool: {\n" +
        "    params: v.object({ name: v.string(), args: v.optional(v.record(v.string(), v.unknown()), {}) }),\n" +
        "    result: v.object({ result: v.unknown() })\n" +
        "  },\n" +
        "  /** The open document as a `.fig` file, which the frame then counts as saved, as a download. */\n",
    ],
  ]);

  ed.change("embedder runs tools");
  ed.edit("src/app/document/io/embedder.ts", [
    [
      "  /** Whether the document's tab is still open. */\n  isOpen: (document: Document) => boolean\n",
      "  /** Whether the document's tab is still open. */\n  isOpen: (document: Document) => boolean\n" +
        "  /** MyWorkspace: runs one of the editor's tools on the document. */\n" +
        "  runTool?: (document: Document, name: string, args: Record<string, unknown>) => Promise<unknown>\n",
    ],
    [
      "      async export() {\n",
      "      async tool({ name, args }) {\n" +
        "        const open = document && io.isOpen(document) ? document : null\n" +
        "        if (!open || !io.runTool) throw new Error('No document is open')\n" +
        "        return { result: await io.runTool(open, name, args) }\n" +
        "      },\n" +
        "      async export() {\n",
    ],
  ]);

  ed.write(
    "src/app/embed/myworkspace-tools.ts",
    [
      "// MyWorkspace: an agent's call of one editor tool on the embedded document, as the",
      "// editor's own MCP server runs it (same tools, same results), on the page on screen.",
      "import { makeFigmaFromStore } from '@/app/automation/bridge/figma-factory'",
      "import { prepareAutomationTarget } from '@/app/automation/bridge/target'",
      "import { createAutomationToolHandler } from '@/app/automation/bridge/tool-handlers'",
      "import type { EditorStore } from '@/app/editor/active-store'",
      "",
      "const handleTool = createAutomationToolHandler(makeFigmaFromStore)",
      "const SKIPPED = new Set(" + JSON.stringify(OFFLINE_SKIPPED) + ")",
      "",
      "export async function runEmbeddedTool(",
      "  store: EditorStore,",
      "  name: string,",
      "  args: Record<string, unknown>",
      "): Promise<unknown> {",
      "  if (SKIPPED.has(name)) throw new Error(`${name} is not available in MyWorkspace`)",
      "  const pageId = store.state.currentPageId",
      "  const target = {",
      "    store,",
      "    documentId: 'myworkspace',",
      "    documentName: store.state.documentName,",
      "    pageId,",
      "    pageName: store.graph.getNode(pageId)?.name ?? ''",
      "  }",
      "  await prepareAutomationTarget(target)",
      "  const response = (await handleTool(target, { name, args })) as { result?: unknown }",
      "  return response.result ?? null",
      "}",
      "",
    ].join("\n"),
  );

  ed.change("workspace view passes the tool runner");
  ed.edit("src/views/WorkspaceView.vue", [
    [
      "import { startEmbedderBridge } from '@/app/document/io/embedder'\n",
      "import { startEmbedderBridge } from '@/app/document/io/embedder'\n" +
        "import { runEmbeddedTool } from '@/app/embed/myworkspace-tools'\n",
    ],
    [
      "        isOpen: (store) => getTabForStore(store) !== undefined\n",
      "        isOpen: (store) => getTabForStore(store) !== undefined,\n" +
        "        runTool: IS_MYWORKSPACE ? runEmbeddedTool : undefined\n",
    ],
  ]);
}

/** Bun script for the build: the tools' manifest the app gives agents. */
export const TOOLS_MANIFEST_SCRIPT = [
  "import { ALL_TOOLS, isToolExposed, toolInputFor, toolJSONSchema, toolChangesDocument } from '@open-pencil/core/tools'",
  "const skip = new Set(" + JSON.stringify(OFFLINE_SKIPPED) + ")",
  "const tools = ALL_TOOLS.filter((d) => isToolExposed(d, 'mcp') && !skip.has(d.name)).map((d) => {",
  "  const { $schema: _dialect, ...input } = toolJSONSchema(toolInputFor(d, 'mcp'), {",
  "    target: 'draft-07', typeMode: 'input', errorMode: 'ignore'",
  "  }) as Record<string, unknown>",
  "  return { name: d.name, description: d.description, mutates: toolChangesDocument(d), input }",
  "})",
  "await Bun.write(process.argv[2], JSON.stringify(tools))",
].join("\n");
