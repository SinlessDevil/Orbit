import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { Bridge } from "../shared/types";
import { exposeWorlds } from "../features/worlds/infrastructure/preload";
import { exposeNotes } from "../features/notes/infrastructure/preload";
import { exposeDesign } from "../features/design/infrastructure/preload";
import { exposeHtmlPreview } from "../platform/preview/infrastructure/preload";
exposeWorlds();
exposeNotes();
exposeDesign();
exposeHtmlPreview();
let flushBeforeClose: () => Promise<void> = async () => {};
ipcRenderer.on("workspace:before-close", async () => {
  await flushBeforeClose();
  ipcRenderer.send("workspace:ready-close");
});
const api: Bridge = {
  load: () => ipcRenderer.invoke("workspace:load"),
  mutate: (operation, payload) =>
    ipcRenderer.invoke("workspace:mutate", operation, payload),
  addFiles: (cardId) => ipcRenderer.invoke("workspace:add-files", cardId),
  dropFiles: (cardId, files) =>
    ipcRenderer.invoke(
      "workspace:drop-files",
      cardId,
      files.map((f) => webUtils.getPathForFile(f)).filter(Boolean),
    ),
  pasteImage: (cardId) => ipcRenderer.invoke("workspace:paste-image", cardId),
  openAttachment: (id) => ipcRenderer.invoke("workspace:open-attachment", id),
  openExternal: (url) => ipcRenderer.invoke("workspace:external", url),
  storage: () => ipcRenderer.invoke("workspace:storage"),
  openDataFolder: () => ipcRenderer.invoke("workspace:open-data"),
  cleanStorage: () => ipcRenderer.invoke("workspace:clean"),
  dataUsage: () => ipcRenderer.invoke("workspace:data-usage"),
  clearHistory: () => ipcRenderer.invoke("workspace:clear-history"),
  clearCache: () => ipcRenderer.invoke("workspace:clear-cache"),
  deleteBackups: (names: string[]) =>
    ipcRenderer.invoke("workspace:delete-backups", names),
  backup: () => ipcRenderer.invoke("workspace:backup"),
  restore: () => ipcRenderer.invoke("workspace:restore"),
  onClosing: (callback) => {
    flushBeforeClose = callback;
    return () => {
      flushBeforeClose = async () => {};
    };
  },
};
contextBridge.exposeInMainWorld("workspace", Object.freeze(api));
