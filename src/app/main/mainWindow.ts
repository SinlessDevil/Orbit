// The single app window: security settings, navigation/permission/network
// lockdown, and the close handshake (renderer flushes saves, main waits for
// active operations, then the window really closes).
import {
  BrowserWindow,
  ipcMain,
  type BrowserWindowConstructorOptions,
  type IpcMainEvent,
} from "electron";
import path from "node:path";
import { isAppSender, isAppUrl } from "./ipcGuard";
import { registerPreviewKeyboard } from "../../platform/preview/main/registerPreviewKeyboard";
import { guardDesignFrame } from "../../platform/design-editor/main/designFramePolicy";

/**
 * Windows draws its caption buttons on the right in Orbit colors; macOS keeps
 * the traffic lights on the left, centered in the 32 px strip.
 */
function titleBarOptions(): BrowserWindowConstructorOptions {
  if (process.platform === "darwin")
    return { titleBarStyle: "hidden", trafficLightPosition: { x: 12, y: 10 } };
  return {
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#0d121b", symbolColor: "#9aa3b2", height: 32 },
  };
}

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
    backgroundColor: "#0b1019", // Orbit --gray-01, shown before the renderer paints
    title: deps.title,
    autoHideMenuBar: true,
    // Orbit title bar: the renderer draws its own strip (WindowTitleBar);
    // the system keeps its native window buttons over it.
    ...titleBarOptions(),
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
      win.webContents.send("shell:before-close");
    }
    finishClose();
  });
  const onReadyClose = (event: IpcMainEvent) => {
    if (!win.isDestroyed() && isAppSender(event, win)) {
      frontendReady = true;
      finishClose();
    }
  };
  ipcMain.on("shell:ready-close", onReadyClose);
  // On macOS the app outlives its window and may open a new one.
  win.on("closed", () => ipcMain.off("shell:ready-close", onReadyClose));
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e, url) => {
    if (!isAppUrl(url)) e.preventDefault();
  });
  // Every permission, child-frame navigation and download is refused, except
  // the few the design editor frame needs (designFramePolicy).
  guardDesignFrame(win);
  win.webContents.session.webRequest.onBeforeRequest(
    { urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] },
    (_details, callback) => callback({ cancel: true }),
  );
  win.webContents.on("render-process-gone", (_e, details) =>
    deps.log({ event: "render-process-gone", ...details }),
  );
  win.on("unresponsive", () => deps.log({ event: "window-unresponsive" }));
  win.loadURL("room://app/index.html");
  return { win, finishClose };
}
