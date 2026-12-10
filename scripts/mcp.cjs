// MCP server of Orbit (formerly My Workspace) for agents (Claude Code, Codex, ...): started by
// the agent over stdio (see .mcp.json), it forwards tool calls to the running
// app, which serves its sections' tools on this computer only
// (src/platform/agents/main/agentServer.ts; port and token in
// <data>/runtime/agents.json). While the app is closed it still lists the
// tools the app had last time, and every call answers that the app must be
// opened. Data folder: MYWORKSPACE_DATA_DIR, else <project>/data.
//   node scripts/mcp.cjs
const fs = require("node:fs");
const path = require("node:path");
const { Server } = require("@modelcontextprotocol/sdk/server/index.js");
const {
  StdioServerTransport,
} = require("@modelcontextprotocol/sdk/server/stdio.js");
const {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} = require("@modelcontextprotocol/sdk/types.js");

const PROTOCOL = 1;
const CLOSED =
  "Orbit (the My Workspace app) is not running. Ask the user to open Orbit, then try again.";
const DISABLED =
  "Agent access is turned off in Orbit (Settings → Agents (MCP)). Ask the user to turn it on.";

function projectRoot() {
  let dir = path.resolve(__dirname, "..");
  for (let i = 0; i < 7; i++) {
    if (fs.existsSync(path.join(dir, ".room-home"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(__dirname, "..");
}
const dataDir = path.resolve(
  process.env.MYWORKSPACE_DATA_DIR || path.join(projectRoot(), "data"),
);
const runtime = path.join(dataDir, "runtime");
const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(runtime, file), "utf8"));
  } catch {
    return null;
  }
};
const accessOff = () => readJson("agent-access.json")?.enabled === false;

/** Section guides: the project's skills (.claude/skills/workspace-<section>). */
const GUIDES = (() => {
  try {
    return fs
      .readdirSync(path.join(projectRoot(), ".claude", "skills"))
      .filter((name) => name.startsWith("workspace-"))
      .map((name) => name.slice("workspace-".length));
  } catch {
    return [];
  }
})();
const guideTool = {
  name: "workspace_guide",
  title: "How to work with a section",
  description:
    "Read this before creating or changing anything in a section: the step-by-step guide (structure, naming, which tools to call, examples). Works while the app is closed.",
  inputSchema: {
    type: "object",
    properties: { section: { type: "string", enum: GUIDES } },
    required: ["section"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
};
function guide(section) {
  if (!GUIDES.includes(section))
    throw new Error(
      "No guide for " + section + "; guides: " + GUIDES.join(", "),
    );
  const file = path.join(
    projectRoot(),
    ".claude",
    "skills",
    "workspace-" + section,
    "SKILL.md",
  );
  return fs.readFileSync(file, "utf8").replace(/^---[\s\S]*?---\s*/, "");
}

class Unavailable extends Error {}

/** Calls the running app; Unavailable when it is closed or access is off. */
async function app(method, route, body) {
  const connection = readJson("agents.json");
  if (!connection || connection.protocol !== PROTOCOL)
    throw new Unavailable(accessOff() ? DISABLED : CLOSED);
  let response;
  try {
    response = await fetch(`http://127.0.0.1:${connection.port}${route}`, {
      method,
      headers: {
        authorization: "Bearer " + connection.token,
        "content-type": "application/json",
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Unavailable(CLOSED);
  }
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 403)
    throw new Unavailable(CLOSED);
  if (!response.ok) throw new Error(payload.error || "Request failed");
  return payload;
}

const server = new Server(
  { name: "my-workspace", version: "1.0.0" },
  {
    capabilities: { tools: {} },
    instructions: [
      "Tools for Orbit (formerly My Workspace), the user's local app with sections: Tasks (Kanban boards), Notes, Worlds (ideas as constellations of stars), Design (Figma-like .fig documents) and Resources (a library of reusable assets such as Unity VFX, kept as folders).",
      "Start with workspace_overview to see what exists and the interface language; write new content in that language unless the user asks otherwise.",
      "Before creating or changing anything in a section, read its guide with workspace_guide and follow it.",
      "Find ids with the list tools, read before changing, and refer to items by id. Deleting means archiving: nothing is removed for good.",
      "If a tool says the app is not running, ask the user to open Orbit; do not try to start it yourself.",
    ].join(" "),
  },
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  let tools;
  try {
    tools = (await app("GET", "/v1/tools")).tools;
  } catch {
    tools = readJson("agent-tools.json")?.tools;
  }
  if (!Array.isArray(tools) || !tools.length)
    tools = [
      {
        name: "workspace_overview",
        title: "Workspace overview",
        description:
          "Shows what Orbit holds. The app has not served its tools yet: open it once to list them all.",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true },
      },
    ];
  return { tools: [guideTool, ...tools] };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name === guideTool.name)
    try {
      const text = guide(request.params.arguments?.section);
      return { content: [{ type: "text", text }] };
    } catch (error) {
      return {
        isError: true,
        content: [{ type: "text", text: error.message }],
      };
    }
  try {
    const { result } = await app("POST", "/v1/call", {
      name: request.params.name,
      arguments: request.params.arguments ?? {},
    });
    const text =
      typeof result === "string" ? result : JSON.stringify(result, null, 1);
    return { content: [{ type: "text", text }] };
  } catch (error) {
    return {
      isError: true,
      content: [{ type: "text", text: String(error.message || error) }],
    };
  }
});

server.connect(new StdioServerTransport()).catch((error) => {
  console.error(error);
  process.exit(1);
});
