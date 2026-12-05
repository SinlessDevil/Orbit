// Answers the Windows installer (Squirrel.Windows). It starts the installed
// EXE with --squirrel-install / -updated / -uninstall / -obsolete and expects
// it to finish within seconds and quit, before any window, data folder or
// database exists. Shortcuts are made by the installer's own Update.exe.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { installerEvent, updateExeArgs } from "./installation";

/** True when the app was started by the installer and must quit now. */
export function answerInstallerEvent(): boolean {
  if (process.platform !== "win32") return false;
  const event = installerEvent(process.argv),
    args = updateExeArgs(event, path.basename(process.execPath));
  if (!args) return false;
  // Squirrel layout: <root>\Update.exe, <root>\app-<version>\MyWorkspace.exe.
  const root = path.resolve(path.dirname(process.execPath), "..");
  if (event === "install" || event === "updated") keepUninstallIcon(root);
  if (args.length > 0)
    spawnSync(path.join(root, "Update.exe"), args, {
      timeout: 10_000,
      windowsHide: true,
    });
  if (event === "uninstall") removeEmptyStartMenuFolder(root);
  return true;
}

/**
 * Update.exe removes the Start menu shortcut but leaves its folder, named
 * like the install folder (the EXE's company name, Orbit); it goes only when
 * empty.
 */
function removeEmptyStartMenuFolder(root: string) {
  try {
    fs.rmdirSync(
      path.join(
        process.env.APPDATA ?? "",
        "Microsoft",
        "Windows",
        "Start Menu",
        "Programs",
        path.basename(root),
      ),
    );
  } catch {
    // Not empty or already gone.
  }
}

/**
 * Windows "Installed apps" shows the uninstall entry's DisplayIcon. Squirrel
 * would download one from the package's iconUrl (Electron's icon) only when
 * <root>\app.ico is missing, so the app puts its own icon there first, which
 * keeps installing offline, and names it in its entry (Squirrel's key is the
 * install folder's name; uninstall removes the whole key).
 */
function keepUninstallIcon(root: string) {
  const icon = path.join(root, "app.ico");
  try {
    fs.copyFileSync(path.join(process.resourcesPath, "app.ico"), icon);
    spawnSync(
      "reg.exe",
      [
        "add",
        "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\" +
          path.basename(root),
        "/v",
        "DisplayIcon",
        "/t",
        "REG_SZ",
        "/d",
        icon,
        "/f",
      ],
      { timeout: 5_000, windowsHide: true },
    );
  } catch {
    // Only the icon in the list is affected; installing goes on.
  }
}
