import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { Bridge } from "../shared/types";
import { exposeWorlds } from "../features/worlds/infrastructure/preload";
import { exposeNotes } from "../features/notes/infrastructure/preload";
import { exposeDesign } from "../features/design/infrastructure/preload";
import { exposeResources } from "../features/resources/infrastructure/preload";
import { exposeHtmlPreview } from "../platform/preview/infrastructure/preload";
import { exposeShell } from "../app/infrastructure/shellPreload";
exposeWorlds();
exposeNotes();
exposeDesign();
exposeResources();
exposeHtmlPreview();
exposeShell();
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
};
contextBridge.exposeInMainWorld("workspace", Object.freeze(api));
