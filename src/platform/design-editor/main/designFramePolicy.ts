// What the bundled design editor frame (room-design://editor) may do beyond
// the app's lockdown, which denies every permission, navigation and download:
// - read and write the clipboard (copy and paste shapes, copy as PNG) and list
//   the computer's fonts — and only this frame, never the app page or a preview;
// - download what it exported itself (PNG, SVG, PDF: blob: URLs of its own
//   origin), always through a save dialog;
// - stay on its own origin: a child frame opens the editor or an HTML preview
//   and then navigates only within that origin.
import { dialog, type BrowserWindow } from "electron";
import {
  isAllowedFrameNavigation,
  isEditorDownload,
  isEditorPermission,
} from "../frameRules";

export function guardDesignFrame(win: BrowserWindow) {
  const contents = win.webContents,
    session = contents.session;
  session.setPermissionRequestHandler((_wc, permission, callback, details) =>
    callback(isEditorPermission(permission, details.requestingUrl)),
  );
  session.setPermissionCheckHandler((_wc, permission, requestingOrigin) =>
    isEditorPermission(permission, requestingOrigin),
  );
  contents.on("will-frame-navigate", (event) => {
    if (
      !event.isMainFrame &&
      !isAllowedFrameNavigation(event.frame?.url ?? "", event.url)
    )
      event.preventDefault();
  });
  session.on("will-download", (_event, item) => {
    if (!isEditorDownload(item.getURL()) || win.isDestroyed())
      return item.cancel();
    // Asked here (not by Electron's default) so the choice is explicit.
    const target = dialog.showSaveDialogSync(win, {
      defaultPath: item.getFilename(),
    });
    if (target) item.setSavePath(target);
    else item.cancel();
  });
}
