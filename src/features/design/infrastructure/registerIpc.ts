import { dialog, type BrowserWindow } from "electron";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { DesignService } from "../application/service";
import type { DesignEditorAgent } from "./editorAgent";
import type { ImagePreviewCache } from "./imagePreviewCache";

const previewKey = z.object({
  hash: z.string().regex(/^[a-f0-9]{64}$/),
  edge: z.number().refine((n) => [128, 256, 512, 1024, 2048].includes(n)),
});
const preview = z.object({
  bytes: z
    .instanceof(Uint8Array)
    .refine((b) => b.length > 0 && b.length <= 16 * 1024 * 1024),
  originalWidth: z.number().int().min(1).max(1_000_000),
  originalHeight: z.number().int().min(1).max(1_000_000),
});
export type RegisterHandler = (
  channel: string,
  handler: (...args: unknown[]) => unknown,
) => void;
/** One channel per Design operation; every argument is validated here or in the service. */
export function registerDesignIpc(
  register: RegisterHandler,
  service: () => DesignService,
  window: () => BrowserWindow,
  t: (key: string) => string,
  editorIndex: () => string,
  agent: DesignEditorAgent,
  previews: ImagePreviewCache,
) {
  // Loading also adds pictures missing for files saved before thumbnails.
  register("design:load", () => service().refreshPreviews());
  register("design:execute", (command) => service().execute(command));
  register("design:create", (id, title) => service().create(id, title));
  register("design:file", (id) => service().file(id));
  register("design:save", (id, bytes) => service().save(id, bytes));
  register("design:versions", (id) => service().versions(id));
  register("design:import", async () => {
    const result = await dialog.showOpenDialog(window(), {
      title: t("Импорт макетов"),
      properties: ["openFile", "multiSelections"],
      filters: [{ name: "Figma", extensions: ["fig"] }],
    });
    return result.canceled
      ? null
      : service().importFiles(result.filePaths, randomUUID);
  });
  register("design:export", async (id) => {
    const docId = z.string().uuid().parse(id),
      title = service()
        .load()
        .documents.find((d) => d.id === docId)?.title;
    const result = await dialog.showSaveDialog(window(), {
      title: t("Экспорт макета"),
      defaultPath:
        (title || "design").replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ") + ".fig",
      filters: [{ name: "Figma", extensions: ["fig"] }],
    });
    if (result.canceled || !result.filePath) return null;
    await service().exportTo(docId, result.filePath);
    return path.basename(result.filePath);
  });
  register("design:available", () => fs.existsSync(editorIndex()));
  // The window's answer to an agent's calls on a design (editorAgent.ts).
  register("design:agent-reply", (reply) => agent.reply(reply));
  // The editor's image copies kept between openings (imagePreviewCache.ts).
  register("design:image-preview", (key) =>
    previews.load(previewKey.parse(key)),
  );
  register("design:keep-image-preview", (key, value) =>
    previews.keep(previewKey.parse(key), preview.parse(value)),
  );
}
