// Native keyboard routing reaches an opaque preview iframe without giving it
// a preload bridge, injected scripts, or access to its parent document.
import type { WebContents } from "electron";
import { PREVIEW_ESCAPE_CHANNEL, PREVIEW_SCHEME } from "../contracts";

export function registerPreviewKeyboard(contents: WebContents) {
  contents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown" || input.key !== "Escape") return;
    const frame = contents.focusedFrame;
    if (
      !frame ||
      frame === contents.mainFrame ||
      !frame.url.startsWith(PREVIEW_SCHEME + "://html/")
    )
      return;
    const url = new URL(frame.url);
    if (
      url.protocol !== PREVIEW_SCHEME + ":" ||
      url.hostname !== "html" ||
      !/^\/[a-f0-9]{64}$/.test(url.pathname)
    )
      return;
    event.preventDefault();
    if (!input.isAutoRepeat) contents.send(PREVIEW_ESCAPE_CHANNEL);
  });
}
