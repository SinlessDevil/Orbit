import { contextBridge, ipcRenderer } from "electron";
import { PREVIEW_ESCAPE_CHANNEL, type HtmlPreviewBridge } from "../contracts";

export function exposeHtmlPreview() {
  const api: HtmlPreviewBridge = {
    onEscape: (callback) => {
      const handler = () => callback();
      ipcRenderer.on(PREVIEW_ESCAPE_CHANNEL, handler);
      return () => ipcRenderer.removeListener(PREVIEW_ESCAPE_CHANNEL, handler);
    },
  };
  contextBridge.exposeInMainWorld("htmlPreview", Object.freeze(api));
}
