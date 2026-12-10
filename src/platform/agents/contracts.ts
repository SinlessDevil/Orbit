// Agent access (MCP): the tools each section offers an agent, and what the
// Settings panel shows. Sections describe their own tools next to their
// services; the app composes them and serves them only on this computer
// (platform/agents/main/agentServer.ts). The MCP side is the bridge
// scripts/mcp.cjs, which agents such as Claude Code and Codex start.
import type { z } from "zod";

/** Sections an agent's change can touch (the window reloads that one). */
export type AgentSection =
  "tasks" | "notes" | "worlds" | "design" | "resources";

/** Version of the app ↔ bridge protocol (GET /v1/tools, POST /v1/call). */
export const AGENT_PROTOCOL = 1;

export interface AgentTool<Input extends z.ZodType = z.ZodType> {
  /** snake_case, starting with the section: tasks_get_board. */
  name: string;
  /** Short human name. */
  title: string;
  /** What it does and when to use it, written for the agent (English). */
  description: string;
  /** Validated before `run`; its JSON schema is what the agent sees. */
  input: Input;
  /** Reads only; changes go through the section's commands. */
  readOnly: boolean;
  /** The section a writing tool changes; the window reloads it after. */
  changes?: AgentSection;
  /** Returns plain JSON data or text; throws to report an error. */
  run(input: z.infer<Input>): unknown | Promise<unknown>;
}

/** Builds a tool with its input type checked against its schema. */
export function agentTool<Input extends z.ZodType>(
  tool: AgentTool<Input>,
): AgentTool {
  return tool as unknown as AgentTool;
}

/** What the bridge receives about one tool. */
export interface AgentToolManifest {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint?: boolean;
  };
}

/** Settings: whether agents may connect, and where the app listens. */
export interface AgentAccessStatus {
  enabled: boolean;
  /** Local port while serving; null when off or not started. */
  port: number | null;
}
