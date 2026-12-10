// Agent access (MCP), composed: every section's agent tools plus the
// workspace overview, served on this computer for the bridge scripts/mcp.cjs,
// and the Settings channels to see it and turn it off.
import { z } from "zod";
import { agentTool, type AgentTool } from "../../platform/agents/contracts";
import { createAgentServer } from "../../platform/agents/main/agentServer";
import type { TasksService } from "../../features/tasks/application/TasksService";
import {
  tasksAgentTools,
  tasksSummary,
} from "../../features/tasks/infrastructure/agentTools";
import { tasksWriteTools } from "../../features/tasks/infrastructure/agentWriteTools";
import { notesWriteTools } from "../../features/notes/infrastructure/agentWriteTools";
import { worldsWriteTools } from "../../features/worlds/infrastructure/agentWriteTools";
import { designWriteTools } from "../../features/design/infrastructure/agentWriteTools";
import { designEditorTools } from "../../features/design/infrastructure/agentEditorTools";
import {
  readEditorTools,
  type DesignEditorAgent,
  type EditorToolInfo,
} from "../../features/design/infrastructure/editorAgent";
import {
  worldsAgentTools,
  worldsSummary,
} from "../../features/worlds/infrastructure/agentTools";
import {
  notesAgentTools,
  notesSummary,
} from "../../features/notes/infrastructure/agentTools";
import {
  designAgentTools,
  designSummary,
} from "../../features/design/infrastructure/agentTools";
import {
  resourcesAgentTools,
  resourcesSummary,
} from "../../features/resources/infrastructure/agentTools";
import type { composeModules } from "./composeModules";
import type { IpcGuard } from "./ipcGuard";

type Modules = ReturnType<typeof composeModules>;

export function createAgentAccess(deps: {
  dataDir: string;
  version: string;
  guard: IpcGuard;
  tasks: () => TasksService;
  modules: () => Modules;
  /** Runs agents' calls on a design in the window's editor. */
  designAgent: DesignEditorAgent;
  /** The editor's tool manifest (design-editor/agent-tools.json). */
  editorTools: () => string;
  t: (message: string) => string;
  log: (error: unknown) => void;
  /** Tells the window a section changed (it reloads that section). */
  changed: (section: string) => void;
}) {
  const overview = agentTool({
    name: "workspace_overview",
    title: "Workspace overview",
    description:
      "Start here. Shows what Orbit (the user's workspace app) holds: the interface language, boards (Tasks), worlds of ideas (Worlds), notes, designs and the catalogs of the Resources library, with ids and sizes. Then use the section tools to read or change them.",
    input: z.object({}),
    readOnly: true,
    run: async () => {
      const tasks = deps.tasks().snapshot();
      const m = deps.modules();
      return {
        language: tasks.settings.language,
        tasks: { boards: tasksSummary(tasks) },
        worlds: { worlds: worldsSummary(m.worlds.load()) },
        notes: notesSummary(m.notes.load()),
        design: { designs: designSummary(m.design.load()) },
        resources: resourcesSummary(await m.resources.load()),
      };
    },
  });
  let editorTools: EditorToolInfo[] | null = null;
  const tools: AgentTool[] = [
    overview,
    ...tasksAgentTools(deps.tasks),
    ...tasksWriteTools(deps.tasks),
    ...worldsAgentTools(() => deps.modules().worlds),
    ...worldsWriteTools(() => deps.modules().worlds),
    ...notesAgentTools(() => deps.modules().notes),
    ...notesWriteTools(() => deps.modules().notes),
    ...designAgentTools(() => deps.modules().design),
    ...designWriteTools(() => deps.modules().design),
    ...resourcesAgentTools(() => deps.modules().resources),
    ...designEditorTools(
      () => deps.designAgent,
      () => (editorTools ??= readEditorTools(deps.editorTools())),
    ),
  ];
  const server = createAgentServer({
    dataDir: deps.dataDir,
    version: deps.version,
    tools: () => tools,
    run: deps.guard.run,
    message: (error) =>
      error instanceof z.ZodError
        ? error.issues
            .map(
              (i) => (i.path.join(".") || "input") + ": " + deps.t(i.message),
            )
            .join("; ")
        : deps.t(error instanceof Error ? error.message : String(error)),
    log: deps.log,
    onChanged: deps.changed,
  });
  deps.guard.handle("shell:agents", () => server.status());
  deps.guard.handle("shell:set-agents", (enabled) =>
    server.setEnabled(z.boolean().parse(enabled)),
  );
  return server;
}
