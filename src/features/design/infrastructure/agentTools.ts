// Agent tools of Design (MCP): the list of designs. Their contents live in
// .fig files that only the open editor reads; tools for them come later.
import { z } from "zod";
import { agentTool, type AgentTool } from "../../../platform/agents/contracts";
import type { DesignService } from "../application/service";
import type { DesignDocument, DesignSnapshot } from "../contracts";

const state = (d: DesignDocument) =>
  d.trashedAt ? "trash" : d.archivedAt ? "archived" : "active";

/** Designs, for the workspace overview. */
export function designSummary(s: DesignSnapshot) {
  return s.documents
    .filter((d) => state(d) === "active")
    .sort((a, b) => a.position - b.position)
    .map((d) => ({ id: d.id, title: d.title }));
}

export function designAgentTools(design: () => DesignService): AgentTool[] {
  return [
    agentTool({
      name: "design_list",
      title: "List designs",
      description:
        "Lists the designs (Figma-like .fig documents) in the Design section: id, title, size, when changed. Their layers are not readable here yet.",
      input: z.object({
        includeArchived: z
          .boolean()
          .optional()
          .describe(
            "Also return archived designs and the trash (default false).",
          ),
      }),
      readOnly: true,
      run: ({ includeArchived }) =>
        design()
          .load()
          .documents.filter((d) => includeArchived || state(d) === "active")
          .sort((a, b) => a.position - b.position)
          .map((d) => ({
            id: d.id,
            title: d.title,
            ...(state(d) !== "active" ? { state: state(d) } : {}),
            size: d.size,
            updatedAt: d.updatedAt,
          })),
    }),
  ];
}
