// When the app quits. Windows: closing the last window quits it. macOS: the
// app stays in the Dock without a window (the close handshake has saved
// everything by then); clicking the Dock icon opens a new window, and Cmd+Q
// closes the window through the same handshake, then quits.
import { app } from "electron";

export function manageAppLifetime(deps: {
  /** False until the first window exists (startup is still opening data). */
  started: () => boolean;
  hasWindow: () => boolean;
  openWindow: () => void;
}) {
  const staysInDock = process.platform === "darwin";
  let quitting = false;
  // A window that holds its close for the handshake cancels a quit in
  // progress; once it really closes, window-all-closed quits again.
  app.on("before-quit", () => {
    quitting = true;
  });
  app.on("window-all-closed", () => {
    if (!staysInDock || quitting) app.quit();
  });
  app.on("activate", () => {
    if (deps.started() && !deps.hasWindow()) deps.openWindow();
  });
}
