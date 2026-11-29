import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { ConstellationsClient } from "../contracts";
export function exposeConstellations() {
  const api: ConstellationsClient = {
    load: () => ipcRenderer.invoke("constellations:load"),
    execute: (command) => ipcRenderer.invoke("constellations:execute", command),
    addFiles: (id) => ipcRenderer.invoke("constellations:files", id),
    dropFiles: (id, files) =>
      ipcRenderer.invoke(
        "constellations:drop",
        id,
        files.map((f) => webUtils.getPathForFile(f)).filter(Boolean),
      ),
    pasteImage: (id) => ipcRenderer.invoke("constellations:paste", id),
    openAttachment: (id) => ipcRenderer.invoke("constellations:open", id),
  };
  contextBridge.exposeInMainWorld("constellations", Object.freeze(api));
}
