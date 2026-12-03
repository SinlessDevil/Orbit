import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { NotesClient } from "../contracts";
/** Restricted `window.notes` bridge: one channel per Notes operation. */
export function exposeNotes() {
  const api: NotesClient = {
    load: () => ipcRenderer.invoke("notes:load"),
    execute: (command) => ipcRenderer.invoke("notes:execute", command),
    addFiles: (id) => ipcRenderer.invoke("notes:files", id),
    dropFiles: (id, files) =>
      ipcRenderer.invoke(
        "notes:drop",
        id,
        files.map((f) => webUtils.getPathForFile(f)).filter(Boolean),
      ),
    pasteImage: (id) => ipcRenderer.invoke("notes:paste", id),
    openAttachment: (id) => ipcRenderer.invoke("notes:open", id),
    versions: (id) => ipcRenderer.invoke("notes:versions", id),
    exportMarkdown: () => ipcRenderer.invoke("notes:export-markdown"),
    importMarkdown: () => ipcRenderer.invoke("notes:import-markdown"),
  };
  contextBridge.exposeInMainWorld("notes", Object.freeze(api));
}
