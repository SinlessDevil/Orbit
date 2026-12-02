// The single app window: security settings, navigation/permission/network
// lockdown, and the close handshake (renderer flushes saves, main waits for
// active operations, then the window really closes).
import { BrowserWindow, ipcMain } from "electron";
import path from "node:path";
import { isAppSender, isAppUrl } from "./ipcGuard";
import { registerPreviewKeyboard } from "../../platform/preview/main/registerPreviewKeyboard";

export function createMainWindow(deps: {
  title: string;
  preloadDir: string;
  /** True when no IPC operation is in flight. */
  isIdle: () => boolean;
  log: (error: unknown) => void;
}) {
  let closeRequested = false,
    frontendReady = false,
    allowClose = false;
  const win = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 900,
    minHeight: 650,
    backgroundColor: "#07090d", // Orbit --gray-01, shown before the renderer paints
    title: deps.title,
    autoHideMenuBar: true,
    // Orbit title bar: the renderer draws its own strip (WindowTitleBar);
    // Windows keeps native caption buttons, drawn in Orbit colors.
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#0a0d12", symbolColor: "#9aa3b2", height: 32 },
    webPreferences: {
      preload: path.join(deps.preloadDir, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });

  /** Closes once the renderer flushed and no operation is running. */
  function finishClose() {
    if (
      closeRequested &&
      frontendReady &&
      deps.isIdle() &&
      !win.isDestroyed()
    ) {
      allowClose = true;
      win.close();
    }
  }

  win.setMenu(null);
  registerPreviewKeyboard(win.webContents);
  win.on("close", (event) => {
    if (
      allowClose ||
      win.webContents.isCrashed() ||
      win.webContents.isLoading()
    )
      return;
    event.preventDefault();
    if (!closeRequested) {
      closeRequested = true;
      win.webContents.send("workspace:before-close");
    }
    finishClose();
  });
  ipcMain.on("workspace:ready-close", (event) => {
    if (isAppSender(event, win)) {
      frontendReady = true;
      finishClose();
    }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e, url) => {
    if (!isAppUrl(url)) e.preventDefault();
  });
  win.webContents.session.setPermissionRequestHandler(
    (_wc, _permission, callback) => callback(false),
  );
  win.webContents.session.setPermissionCheckHandler(() => false);
  win.webContents.session.webRequest.onBeforeRequest(
    { urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] },
    (_details, callback) => callback({ cancel: true }),
  );
  win.webContents.on("render-process-gone", (_e, details) => deps.log(details));
  win.loadURL("room://app/index.html");
  return { win, finishClose };
}
