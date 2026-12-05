import { contextBridge, ipcRenderer } from "electron";
import type { DesignAgentRequest, DesignClient } from "../contracts";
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
    onAgentRequest: (callback) => {
      const listener = (_: unknown, request: DesignAgentRequest) =>
        callback(request);
      ipcRenderer.on("design:agent-request", listener);
      return () => {
        ipcRenderer.removeListener("design:agent-request", listener);
      };
    },
    agentReply: (reply) => ipcRenderer.invoke("design:agent-reply", reply),
    imagePreview: (key) => ipcRenderer.invoke("design:image-preview", key),
    keepImagePreview: (key, preview) =>
      ipcRenderer.invoke("design:keep-image-preview", key, preview),
  };
  contextBridge.exposeInMainWorld("design", Object.freeze(api));
}
