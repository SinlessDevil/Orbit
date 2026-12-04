// Agent calls on a design's layers, run by the bundled editor in the app
// window: main sends the request to the window (design:agent-request), which
// opens the design in the Design section, runs each call through the editor
// and answers on design:agent-reply. The editor's tools and their inputs are
// listed in design-editor/agent-tools.json, written by the editor build.
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type {
  DesignAgentReply,
  DesignAgentRequest,
  DesignEditorCall,
} from "../contracts";

/** One editor tool as its manifest describes it. */
export interface EditorToolInfo {
  name: string;
  description: string;
  /** Whether it changes the document. */
  mutates: boolean;
  /** JSON Schema of its arguments. */
  input: Record<string, unknown>;
}

const manifestSchema = z.array(
  z.object({
    name: z.string().min(1),
    description: z.string(),
    mutates: z.boolean(),
    input: z.record(z.string(), z.unknown()),
  }),
);

/** The editor's tools, read once from the manifest next to its index. */
export function readEditorTools(file: string): EditorToolInfo[] {
  if (!fs.existsSync(file))
    throw new Error(
      "Редактор макетов собран без списка инструментов. Пересоберите его: npm run build:design-editor.",
    );
  return manifestSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
}

const replySchema = z.union([
  z.object({ id: z.string(), results: z.array(z.unknown()) }),
  z.object({ id: z.string(), error: z.string() }),
]);

/** How long the window may take: opening a large design, then every call. */
export const AGENT_REQUEST_TIMEOUT = 180_000;

export function createDesignEditorAgent(deps: {
  /** Sends the request to the app window; false when there is none. */
  send: (request: DesignAgentRequest) => boolean;
  timeoutMs?: number;
}) {
  const pending = new Map<
    string,
    { resolve(results: unknown[]): void; reject(error: Error): void }
  >();
  return {
    /** Runs the calls on the design in the window; each call's result. */
    run(
      designId: string,
      calls: DesignEditorCall[],
      save: boolean,
    ): Promise<unknown[]> {
      const id = randomUUID();
      return new Promise<unknown[]>((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(
            new Error(
              "Окно приложения не ответило вовремя. Проверьте, что My Workspace открыт и макет открывается.",
            ),
          );
        }, deps.timeoutMs ?? AGENT_REQUEST_TIMEOUT);
        pending.set(id, {
          resolve: (results) => {
            clearTimeout(timer);
            resolve(results);
          },
          reject: (error) => {
            clearTimeout(timer);
            reject(error);
          },
        });
        if (!deps.send({ id, designId, calls, save })) {
          pending.get(id)?.reject(new Error("Окно приложения не открыто."));
          pending.delete(id);
        }
      });
    },
    /** The window's answer (validated; an unknown id is ignored). */
    reply(value: unknown) {
      const reply: DesignAgentReply = replySchema.parse(value);
      const request = pending.get(reply.id);
      if (!request) return;
      pending.delete(reply.id);
      if ("error" in reply) request.reject(new Error(reply.error));
      else request.resolve(reply.results);
    },
  };
}
export type DesignEditorAgent = ReturnType<typeof createDesignEditorAgent>;
