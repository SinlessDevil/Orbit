// Restricted window.shell bridge (preload): one channel per shell service,
// and the close handshake (main asks, the page flushes its saves, answers).
import { contextBridge, ipcRenderer } from "electron";
import type { ShellBridge } from "../../shared/shell";

export function exposeShell() {
  let flushBeforeClose: () => Promise<void> = async () => {};
  ipcRenderer.on("shell:before-close", async () => {
    // A save that fails (a broken design editor frame, a refused command)
    // is written to the log, and the window still answers: otherwise main
    // waits for ever and the window can never be closed.
    try {
      await flushBeforeClose();
    } catch (error) {
      await ipcRenderer
        .invoke("shell:report-error", {
          message:
            "Saving before close failed: " + String(error).slice(0, 3000),
          stack:
            error instanceof Error ? error.stack?.slice(0, 20000) : undefined,
        })
        .catch(() => {});
    } finally {
      ipcRenderer.send("shell:ready-close");
    }
  });
  const api: ShellBridge = {
    openExternal: (url) => ipcRenderer.invoke("shell:external", url),
    copyText: (text) => ipcRenderer.invoke("shell:copy-text", text),
    storage: () => ipcRenderer.invoke("shell:storage"),
    openDataFolder: () => ipcRenderer.invoke("shell:open-data"),
    cleanStorage: () => ipcRenderer.invoke("shell:clean"),
    dataUsage: () => ipcRenderer.invoke("shell:data-usage"),
    clearHistory: () => ipcRenderer.invoke("shell:clear-history"),
    clearCache: () => ipcRenderer.invoke("shell:clear-cache"),
    deleteBackups: (names) => ipcRenderer.invoke("shell:delete-backups", names),
    purgeArchive: (sections) =>
      ipcRenderer.invoke("shell:purge-archive", sections),
    clearSection: (section) =>
      ipcRenderer.invoke("shell:clear-section", section),
    backup: () => ipcRenderer.invoke("shell:backup"),
    restore: () => ipcRenderer.invoke("shell:restore"),
    agents: () => ipcRenderer.invoke("shell:agents"),
    setAgents: (enabled) => ipcRenderer.invoke("shell:set-agents", enabled),
    reportError: (report) => ipcRenderer.invoke("shell:report-error", report),
    onDataChanged: (callback) => {
      const listener = (_: unknown, section: unknown) => {
        if (
          section === "tasks" ||
          section === "notes" ||
          section === "worlds" ||
          section === "design" ||
          section === "resources"
        )
          callback(section);
      };
      ipcRenderer.on("shell:data-changed", listener);
      return () => {
        ipcRenderer.removeListener("shell:data-changed", listener);
      };
    },
    onClosing: (callback) => {
      flushBeforeClose = callback;
      return () => {
        flushBeforeClose = async () => {};
      };
    },
  };
  contextBridge.exposeInMainWorld("shell", Object.freeze(api));
}
