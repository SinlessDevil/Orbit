import { contextBridge, ipcRenderer } from "electron";
import type { DesignClient } from "../contracts";
/** Restricted `window.design` bridge: one channel per Design operation. */
export function exposeDesign() {
  const api: DesignClient = {
    load: () => ipcRenderer.invoke("design:load"),
    execute: (command) => ipcRenderer.invoke("design:execute", command),
    create: (id, title) => ipcRenderer.invoke("design:create", id, title),
    file: (id) => ipcRenderer.invoke("design:file", id),
    save: (id, bytes) => ipcRenderer.invoke("design:save", id, bytes),
    versions: (id) => ipcRenderer.invoke("design:versions", id),
    importFiles: () => ipcRenderer.invoke("design:import"),
    exportFile: (id) => ipcRenderer.invoke("design:export", id),
    editorAvailable: () => ipcRenderer.invoke("design:available"),
  };
  contextBridge.exposeInMainWorld("design", Object.freeze(api));
}
