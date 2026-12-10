import { contextBridge, ipcRenderer, webFrame } from "electron";
import type { ResourcesClient } from "../contracts";
/** Restricted `window.resources` bridge: one channel per operation. */
export function exposeResources() {
  const api: ResourcesClient = {
    load: () => ipcRenderer.invoke("resources:load"),
    refresh: () => ipcRenderer.invoke("resources:refresh"),
    execute: (command) => ipcRenderer.invoke("resources:execute", command),
    releaseImages: () => webFrame.clearCache(),
    files: (catalogId, itemId) =>
      ipcRenderer.invoke("resources:files", catalogId, itemId),
    pick: (kind) => ipcRenderer.invoke("resources:pick", kind),
    createItem: (input) => ipcRenderer.invoke("resources:create-item", input),
    replaceMedia: (catalogId, itemId, role, token) =>
      ipcRenderer.invoke(
        "resources:replace-media",
        catalogId,
        itemId,
        role,
        token,
      ),
    instruction: (catalogId) =>
      ipcRenderer.invoke("resources:instruction", catalogId),
    reveal: (catalogId, itemId) =>
      ipcRenderer.invoke("resources:reveal", catalogId ?? null, itemId ?? null),
  };
  contextBridge.exposeInMainWorld("resources", Object.freeze(api));
}
