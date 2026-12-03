import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { WorldsClient } from "../contracts";
export function exposeWorlds() {
  const api: WorldsClient = {
    load: () => ipcRenderer.invoke("worlds:load"),
    execute: (command) => ipcRenderer.invoke("worlds:execute", command),
    addFiles: (id) => ipcRenderer.invoke("worlds:files", id),
    dropFiles: (id, files) =>
      ipcRenderer.invoke(
        "worlds:drop",
        id,
        files.map((f) => webUtils.getPathForFile(f)).filter(Boolean),
      ),
    pasteImage: (id) => ipcRenderer.invoke("worlds:paste", id),
    openAttachment: (id) => ipcRenderer.invoke("worlds:open", id),
  };
  contextBridge.exposeInMainWorld("worlds", Object.freeze(api));
}
