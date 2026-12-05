// Locating the project root (.room-home), the data directory and the language
// to start Chromium with, before the database is opened.
import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chooseDataDir } from "./installation";

const appRoot = () =>
  app.isPackaged ? path.dirname(process.execPath) : app.getAppPath();

/** The nearest folder above the app holding a .room-home marker. */
function findHome(): string | null {
  let cursor = appRoot();
  for (let i = 0; i < 7; i++) {
    if (fs.existsSync(path.join(cursor, ".room-home"))) return cursor;
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  return null;
}

/** See chooseDataDir: tests, the repository, or an installed copy. */
export function resolveDataDir() {
  return chooseDataDir({
    override: process.env.MYWORKSPACE_DATA_DIR,
    home: findHome(),
    packaged: app.isPackaged,
    appRoot: appRoot(),
    appData: app.getPath("appData"),
  });
}

/** Reads the saved language read-only; defaults to Russian. */
export function startupLanguage(dataDir: string): "ru" | "en" {
  const filename = path.join(dataDir, "workspace.sqlite");
  if (!fs.existsSync(filename)) return "ru";
  let reader: DatabaseSync | undefined;
  try {
    reader = new DatabaseSync(filename, { readOnly: true });
    return reader
      .prepare("SELECT value FROM settings WHERE key='language'")
      .get()?.value === JSON.stringify("en")
      ? "en"
      : "ru";
  } catch {
    return "ru";
  } finally {
    reader?.close();
  }
}
