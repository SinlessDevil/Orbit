// App-level IPC: external links, data folder, storage statistics and cleanup,
// backup and restore. Exclusive operations coordinate through the IPC guard.
import { clipboard, dialog, shell, type BrowserWindow } from "electron";
import fsp from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type {
  DataSection,
  DataUsage,
  StorageStats,
} from "../../platform/files/contracts";
import type { IpcGuard } from "./ipcGuard";

export function registerShellIpc(deps: {
  guard: IpcGuard;
  dataDir: string;
  window: () => BrowserWindow;
  t: (message: string) => string;
  log: (entry: unknown) => void;
  stats: () => StorageStats;
  removeUnusedFiles: () => Promise<void>;
  dataUsage: () => Promise<DataUsage>;
  clearHistory: () => Promise<void>;
  clearCache: () => Promise<void>;
  deleteBackups: (names: string[]) => Promise<void>;
  /** Archive or all data of sections, after a backup; returns its path. */
  removeData: (
    kind: "archive" | "all",
    sections: DataSection[],
  ) => Promise<string>;
  writeBackup: (destination: string) => Promise<void>;
  restore: (archive: string) => Promise<void>;
}) {
  const { guard, t } = deps;
  const register = guard.handle;
  register("shell:external", async (url) => {
    const parsed = new URL(z.string().max(8000).parse(url));
    if (!["https:", "http:", "mailto:"].includes(parsed.protocol))
      throw new Error(t("Этот тип ссылки запрещён."));
    await shell.openExternal(parsed.toString());
  });
  register("shell:copy-text", async (text) => {
    clipboard.writeText(z.string().max(20000).parse(text));
  });
  const pageError = z
    .object({
      message: z.string().max(4000),
      stack: z.string().max(20000).optional(),
      componentStack: z.string().max(20000).optional(),
    })
    .strict();
  register("shell:report-error", async (report) => {
    deps.log({ event: "page-error", ...pageError.parse(report) });
  });
  register("shell:storage", deps.stats);
  register("shell:open-data", async () => {
    await shell.openPath(deps.dataDir);
  });
  /** Runs one cleanup alone: no backup reading, other operations finished. */
  const exclusive = async <T>(fn: () => Promise<T>) => {
    if (guard.state.backupReaders)
      throw new Error(t("Дождитесь завершения резервного копирования."));
    guard.state.cleaning = true;
    try {
      await guard.waitForOthers(20);
      return await fn();
    } finally {
      guard.state.cleaning = false;
    }
  };
  register("shell:clean", () =>
    exclusive(async () => {
      await deps.removeUnusedFiles();
      return deps.stats();
    }),
  );
  register("shell:data-usage", deps.dataUsage);
  register("shell:clear-history", () =>
    exclusive(async () => {
      await deps.clearHistory();
      return deps.dataUsage();
    }),
  );
  register("shell:clear-cache", () =>
    exclusive(async () => {
      await deps.clearCache();
      return deps.dataUsage();
    }),
  );
  register("shell:delete-backups", (names) =>
    exclusive(async () => {
      await deps.deleteBackups(
        z.array(z.string().min(1).max(260)).max(500).parse(names),
      );
      return deps.dataUsage();
    }),
  );
  const sections = z
    .array(z.enum(["tasks", "notes", "worlds", "design"]))
    .min(1)
    .max(4);
  register("shell:purge-archive", (chosen) =>
    exclusive(async () => {
      const backup = await deps.removeData("archive", sections.parse(chosen));
      return { usage: await deps.dataUsage(), backup };
    }),
  );
  register("shell:clear-section", (section) =>
    exclusive(async () => {
      const backup = await deps.removeData("all", [
        sections.element.parse(section),
      ]);
      return { usage: await deps.dataUsage(), backup };
    }),
  );
  register("shell:backup", async () => {
    const folder = path.join(deps.dataDir, "backups");
    await fsp.mkdir(folder, { recursive: true });
    const result = await dialog.showSaveDialog(deps.window(), {
      title: t("Сохранить резервную копию"),
      defaultPath: path.join(
        folder,
        "Orbit-" + new Date().toISOString().slice(0, 10) + ".room.zip",
      ),
      filters: [{ name: t("Копия Orbit"), extensions: ["zip"] }],
    });
    if (result.canceled || !result.filePath) return null;
    await deps.writeBackup(result.filePath);
    return result.filePath;
  });
  register("shell:restore", async () => {
    const result = await dialog.showOpenDialog(deps.window(), {
      title: t("Восстановить из резервной копии"),
      properties: ["openFile"],
      filters: [{ name: t("Копия Orbit"), extensions: ["zip"] }],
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
