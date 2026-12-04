// Agent tools that change Design (MCP): a ready .fig file is imported as a
// new design (the same validated import as the "Import .fig" button);
// designs are renamed and archived. Their layers are edited in the editor.
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { agentTool, type AgentTool } from "../../../platform/agents/contracts";
import type { DesignService } from "../application/service";

const id = z.string().min(1).max(100);
const title = z.string().trim().min(1).max(200);

export function designWriteTools(design: () => DesignService): AgentTool[] {
  return [
    agentTool({
      name: "design_import",
      title: "Import a .fig file as a design",
      description:
        "Adds a Figma .fig file from this computer to the Design section as a new design (the file is copied; the original stays). Give an absolute path; `title` renames it (default: the file name). Returns the design id.",
      input: z.object({
        path: z
          .string()
          .min(3)
          .max(1000)
          .describe("Absolute path to a .fig file."),
        title: title.optional(),
      }),
      readOnly: false,
      changes: "design",
      run: async ({ path: file, title: name }) => {
        if (
          !path.isAbsolute(file) ||
          path.extname(file).toLowerCase() !== ".fig"
        )
          throw new Error("Нужен абсолютный путь к файлу .fig.");
        if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile())
          throw new Error("Файл не найден.");
        const documentId = randomUUID();
        await design().importFiles([file], () => documentId);
        if (name)
          design().execute({
            type: "document.rename",
            id: documentId,
            title: name,
          });
        return { designId: documentId };
      },
    }),
    agentTool({
      name: "design_update",
      title: "Rename or archive a design",
      description:
        "Renames a design, or archives it ('delete' for an agent; `archived: false` restores it).",
      input: z.object({
        designId: id,
        title: title.optional(),
        archived: z.boolean().optional(),
      }),
      readOnly: false,
      changes: "design",
      run: ({ designId, title: name, archived }) => {
        if (name)
          design().execute({
            type: "document.rename",
            id: designId,
            title: name,
          });
        if (archived !== undefined)
          design().execute({
            type: "document.archive",
            id: designId,
            archived,
          });
        return { ok: true };
      },
    }),
  ];
}
