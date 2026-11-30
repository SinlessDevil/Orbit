// Locating the project root (.room-home), the data directory and the language
// to start Chromium with, before the database is opened.
import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

function findHome() {
  let cursor = app.isPackaged
    ? path.dirname(process.execPath)
    : app.getAppPath();
  for (let i = 0; i < 7; i++) {
    if (fs.existsSync(path.join(cursor, ".room-home"))) return cursor;
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  return app.isPackaged ? path.dirname(process.execPath) : app.getAppPath();
}

/** MYWORKSPACE_DATA_DIR (tests) or <home>/data. */
export function resolveDataDir() {
  return path.resolve(
    process.env.MYWORKSPACE_DATA_DIR || path.join(findHome(), "data"),
  );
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
