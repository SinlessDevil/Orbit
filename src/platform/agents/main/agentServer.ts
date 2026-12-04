// Serves the sections' agent tools to the MCP bridge (scripts/mcp.cjs), only
// on this computer: 127.0.0.1, a random port, a fresh token per start, no
// browser requests (any Origin header is refused, the Host must be local).
// The port and token go to runtime/agents.json for the bridge; the tool list
// is also kept in runtime/agent-tools.json so the bridge can tell an agent
// which tools exist while the app is closed. Whether agents may connect is
// kept in runtime/agent-access.json (on unless turned off in Settings).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  AGENT_PROTOCOL,
  type AgentAccessStatus,
  type AgentTool,
  type AgentToolManifest,
} from "../contracts";

const MAX_BODY = 1024 * 1024;
const callSchema = z.object({
  name: z.string().min(1).max(100),
  arguments: z.record(z.string(), z.unknown()).optional(),
});

export function agentManifest(tools: readonly AgentTool[]) {
  return tools.map((tool): AgentToolManifest => ({
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: z.toJSONSchema(tool.input, { io: "input" }) as Record<
      string,
      unknown
    >,
    annotations: { readOnlyHint: tool.readOnly, destructiveHint: false },
  }));
}

export function createAgentServer(deps: {
  dataDir: string;
  tools: () => readonly AgentTool[];
  /** Runs a call like an app operation (restore/cleanup wait, close handshake). */
  run: <T>(fn: () => Promise<T>) => Promise<T>;
  /** Turns an error into the message the agent gets (localized). */
  message: (error: unknown) => string;
  log: (error: unknown) => void;
  version: string;
  /** After a writing tool succeeded: the section it changed. */
  onChanged?: (section: NonNullable<AgentTool["changes"]>) => void;
}) {
  const runtime = path.join(deps.dataDir, "runtime"),
    accessFile = path.join(runtime, "agent-access.json"),
    connectionFile = path.join(runtime, "agents.json"),
    manifestFile = path.join(runtime, "agent-tools.json");
  let server: http.Server | null = null,
    port: number | null = null,
    token = Buffer.alloc(0);

  const enabled = () => {
    try {
      return JSON.parse(fs.readFileSync(accessFile, "utf8")).enabled !== false;
    } catch {
      return true;
    }
  };
  const authorized = (header: string | undefined) => {
    const given = Buffer.from(
      header?.startsWith("Bearer ") ? header.slice(7) : "",
    );
    return given.length === token.length && timingSafeEqual(given, token);
  };
  const send = (res: http.ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const readBody = (req: http.IncomingMessage) =>
    new Promise<unknown>((resolve, reject) => {
      const chunks: Buffer[] = [];
      let size = 0;
      req.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BODY) {
          reject(new Error("Request is too large"));
          req.destroy();
        } else chunks.push(chunk);
      });
      req.on("end", () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
        } catch {
          reject(new Error("Request is not JSON"));
        }
      });
      req.on("error", reject);
    });

  async function call(body: unknown) {
    const { name, arguments: args } = callSchema.parse(body);
    const tool = deps.tools().find((t) => t.name === name);
    if (!tool) throw new Error("Unknown tool: " + name);
    const input = tool.input.parse(args ?? {});
    const result = await deps.run(async () => tool.run(input));
    if (tool.changes) deps.onChanged?.(tool.changes);
    return result;
  }

  async function onRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ) {
    const local = ["127.0.0.1:" + port, "localhost:" + port];
    if (req.headers.origin || !local.includes(req.headers.host ?? ""))
      return send(res, 403, { error: "Forbidden" });
    if (!authorized(req.headers.authorization))
      return send(res, 401, { error: "Unauthorized" });
    if (req.method === "GET" && req.url === "/v1/tools")
      return send(res, 200, {
        protocol: AGENT_PROTOCOL,
        app: "MyWorkspace",
        version: deps.version,
        tools: agentManifest(deps.tools()),
      });
    if (req.method === "POST" && req.url === "/v1/call") {
      try {
        const result = await call(await readBody(req));
        return send(res, 200, { result: result ?? null });
      } catch (error) {
        deps.log(error);
        return send(res, 400, { error: deps.message(error) });
      }
    }
    send(res, 404, { error: "Not found" });
  }

  async function start() {
    if (server || !enabled()) return;
    token = Buffer.from(randomBytes(32).toString("hex"));
    const next = http.createServer((req, res) => {
      onRequest(req, res).catch((error) => {
        deps.log(error);
        if (!res.headersSent) send(res, 500, { error: "Internal error" });
      });
    });
    await new Promise<void>((resolve, reject) => {
      next.once("error", reject);
      next.listen(0, "127.0.0.1", () => resolve());
    });
    server = next;
    port = (next.address() as { port: number }).port;
    fs.mkdirSync(runtime, { recursive: true });
    fs.writeFileSync(
      connectionFile,
      JSON.stringify({
        protocol: AGENT_PROTOCOL,
        port,
        token: token.toString(),
        pid: process.pid,
      }),
    );
    fs.writeFileSync(
      manifestFile,
      JSON.stringify(
        { protocol: AGENT_PROTOCOL, tools: agentManifest(deps.tools()) },
        null,
        2,
      ),
    );
  }

  async function stop() {
    const current = server;
    server = null;
    port = null;
    fs.rmSync(connectionFile, { force: true });
    if (current)
      await new Promise<void>((resolve) => current.close(() => resolve()));
  }

  return {
    start,
    stop,
    status: (): AgentAccessStatus => ({ enabled: enabled(), port }),
    /** Turns access on or off; takes effect at once and is remembered. */
    async setEnabled(value: boolean): Promise<AgentAccessStatus> {
      fs.mkdirSync(runtime, { recursive: true });
      fs.writeFileSync(accessFile, JSON.stringify({ enabled: value }));
      if (value) await start();
      else await stop();
      return { enabled: value, port };
    },
  };
}
export type AgentServer = ReturnType<typeof createAgentServer>;
