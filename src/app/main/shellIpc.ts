// App-level IPC: external links, data folder, storage statistics and cleanup,
// backup and restore. Exclusive operations coordinate through the IPC guard.
import { dialog, shell, type BrowserWindow } from "electron";
import fsp from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { StorageStats } from "../../platform/files/contracts";
import type { IpcGuard } from "./ipcGuard";

export function registerShellIpc(deps: {
  guard: IpcGuard;
  dataDir: string;
  window: () => BrowserWindow;
  t: (message: string) => string;
  stats: () => StorageStats;
  removeUnusedFiles: () => Promise<void>;
  writeBackup: (destination: string) => Promise<void>;
  restore: (archive: string) => Promise<void>;
}) {
  const { guard, t } = deps;
  const register = guard.handle;
  register("workspace:external", async (url) => {
    const parsed = new URL(z.string().max(8000).parse(url));
    if (!["https:", "http:", "mailto:"].includes(parsed.protocol))
      throw new Error(t("Этот тип ссылки запрещён."));
    await shell.openExternal(parsed.toString());
  });
  register("workspace:storage", deps.stats);
  register("workspace:open-data", async () => {
    await shell.openPath(deps.dataDir);
  });
  register("workspace:clean", async () => {
    if (guard.state.backupReaders)
      throw new Error(t("Дождитесь завершения резервного копирования."));
    guard.state.cleaning = true;
    try {
      await guard.waitForOthers(20);
      await deps.removeUnusedFiles();
      return deps.stats();
    } finally {
      guard.state.cleaning = false;
    }
  });
  register("workspace:backup", async () => {
    const folder = path.join(deps.dataDir, "backups");
    await fsp.mkdir(folder, { recursive: true });
    const result = await dialog.showSaveDialog(deps.window(), {
      title: t("Сохранить резервную копию"),
      defaultPath: path.join(
        folder,
        "MyWorkspace-" + new Date().toISOString().slice(0, 10) + ".room.zip",
      ),
      filters: [{ name: t("Копия MyWorkspace"), extensions: ["zip"] }],
    });
    if (result.canceled || !result.filePath) return null;
    await deps.writeBackup(result.filePath);
    return result.filePath;
  });
  register("workspace:restore", async () => {
    const result = await dialog.showOpenDialog(deps.window(), {
      title: t("Восстановить из резервной копии"),
      properties: ["openFile"],
      filters: [{ name: t("Копия MyWorkspace"), extensions: ["zip"] }],
    });
    if (result.canceled) return false;
    const confirm = await dialog.showMessageBox(deps.window(), {
      type: "question",
      buttons: [t("Отмена"), t("Восстановить")],
      defaultId: 0,
      cancelId: 0,
      title: t("Восстановление"),
      message: t("Заменить задачи, заметки и миры данными из копии?"),
      detail: t(
        "Перед заменой приложение сохранит полную резервную копию текущих данных.",
      ),
    });
    if (confirm.response !== 1) return false;
    guard.state.restoring = true;
    try {
      await guard.waitForOthers(10);
      await deps.restore(result.filePaths[0]);
      return true;
    } finally {
      guard.state.restoring = false;
    }
  });
}
