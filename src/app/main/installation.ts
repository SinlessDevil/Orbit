// Pure rules for where the app keeps its data and how it answers the Windows
// installer (Squirrel.Windows). No Electron or filesystem access here, so the
// rules can be tested without starting the app.
import path from "node:path";

export interface DataDirInput {
  /** MYWORKSPACE_DATA_DIR, if set. */
  override?: string;
  /** Folder holding a .room-home marker, if one was found. */
  home: string | null;
  /** True for a packaged EXE (out/, an installed copy). */
  packaged: boolean;
  /** Folder of the EXE (packaged) or the app (development). */
  appRoot: string;
  /** Electron's appData: %APPDATA% on Windows, ~/Library/Application Support on macOS. */
  appData: string;
}

/**
 * MYWORKSPACE_DATA_DIR (tests) wins; next to a .room-home marker the data is
 * <home>/data (the repository: development and its out/ build); an installed
 * copy keeps it in %APPDATA%\MyWorkspace\data, outside the program folder that
 * the installer replaces on update and removes on uninstall.
 */
export function chooseDataDir(input: DataDirInput): string {
  if (input.override) return path.resolve(input.override);
  if (input.home) return path.join(input.home, "data");
  if (input.packaged) return path.join(input.appData, "MyWorkspace", "data");
  return path.join(input.appRoot, "data");
}

export type InstallerEvent =
  "install" | "updated" | "uninstall" | "obsolete" | "firstrun";

/** The --squirrel-* event the installer started the app with, if any. */
export function installerEvent(argv: readonly string[]): InstallerEvent | null {
  const match =
    /^--squirrel-(install|updated|uninstall|obsolete|firstrun)$/.exec(
      argv[1] ?? "",
    );
  return match ? (match[1] as InstallerEvent) : null;
}

/**
 * Arguments for the installer's Update.exe that answer an event: shortcuts
 * in the Start menu and on the desktop on install, the Start menu one renewed
 * on update (a desktop shortcut the user removed stays removed), both removed
 * on uninstall. null: not an event the app must answer and quit (first run
 * after install starts the app normally).
 */
export function updateExeArgs(
  event: InstallerEvent | null,
  exeName: string,
): string[] | null {
  switch (event) {
    case "install":
      return [
        "--createShortcut=" + exeName,
        "--shortcut-locations=StartMenu,Desktop",
      ];
    case "updated":
      return ["--createShortcut=" + exeName, "--shortcut-locations=StartMenu"];
    case "uninstall":
      return [
        "--removeShortcut=" + exeName,
        "--shortcut-locations=StartMenu,Desktop",
      ];
    case "obsolete":
      return [];
    default:
      return null;
  }
}
