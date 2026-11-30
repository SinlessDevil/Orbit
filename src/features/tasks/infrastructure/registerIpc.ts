// Tasks IPC: snapshot, typed commands and card attachment import.
// Registered through the app's guarded `register` (sender checks, errors).
import { dialog, type BrowserWindow } from "electron";
import path from "node:path";
import { z } from "zod";
import type { FileStoragePort } from "../../../platform/files/contracts";
import type { RegisterHandler } from "../../../app/main/ipcGuard";
import type { TasksService } from "../application/TasksService";

const cardId = z.string().uuid();

export function registerTasksIpc(deps: {
  register: RegisterHandler;
  tasks: () => TasksService;
  files: () => FileStoragePort;
  window: () => BrowserWindow;
  t: (message: string) => string;
  /** Settings may change the language; the window title follows it. */
  onSettingsChanged: () => void;
}) {
  const { register, tasks, files, t } = deps;
  async function importFile(id: string, source: string) {
    tasks().requireCard(id);
    tasks().addAttachment(id, await files().ingest(source));
  }
  register("workspace:load", () => tasks().snapshot());
  register("workspace:mutate", (op, input) => {
    z.string().max(50).parse(op);
    const result = tasks().apply(op, input);
    if (op === "settings.update") deps.onSettingsChanged();
    return result;
  });
  register("workspace:add-files", async (id) => {
    cardId.parse(id);
    tasks().requireCard(id);
    const result = await dialog.showOpenDialog(deps.window(), {
      title: t("Добавить вложения"),
      properties: ["openFile", "multiSelections"],
    });
    if (result.canceled) return null;
    if (result.filePaths.length > 30)
      throw new Error(t("Добавьте не больше 30 файлов за один раз."));
    for (const p of result.filePaths) await importFile(id, p);
    return tasks().snapshot();
  });
  register("workspace:drop-files", async (id, paths) => {
    cardId.parse(id);
    z.array(z.string().min(1).max(32768)).max(30).parse(paths);
    for (const p of paths as string[]) {
      if (!path.isAbsolute(p))
        throw new Error(t("Нужен абсолютный путь к файлу."));
      await importFile(id, p);
    }
    return tasks().snapshot();
  });
  register("workspace:paste-image", async (id) => {
    cardId.parse(id);
    tasks().requireCard(id);
    const file = await files().pasteImage();
    if (!file) return null;
    tasks().addAttachment(id, file);
    return tasks().snapshot();
  });
  register("workspace:open-attachment", async (attachmentId) => {
    const a = tasks().requireAttachment(attachmentId);
    await files().open({
      hash: a.blobHash,
      name: a.name,
      size: 0,
      mime: "application/octet-stream",
      hasPreview: false,
    });
  });
}
