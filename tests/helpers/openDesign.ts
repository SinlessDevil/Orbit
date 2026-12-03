// Opens a workspace database with the Design service on isolated data under
// work/, with in-memory .fig files and a clock the test can move.
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { openTasks } from "./openTasks";
import { SqliteWorldsRepository } from "../../src/features/worlds/infrastructure/SqliteWorldsRepository";
import { SqliteNotesRepository } from "../../src/features/notes/infrastructure/SqliteNotesRepository";
import { DesignService } from "../../src/features/design/application/service";
import type { DesignFilesPort } from "../../src/features/design/application/ports";
import { SqliteDesignRepository } from "../../src/features/design/infrastructure/SqliteDesignRepository";
import type { FileStoragePort } from "../../src/platform/files/contracts";

export const noFiles: FileStoragePort = {
  ingest: async () => {
    throw new Error("unused");
  },
  pasteImage: async () => null,
  open: async () => {},
};
/** In-memory .fig storage addressed by SHA-256, like the shared storage. */
export function memoryFiles() {
  const blobs = new Map<string, Uint8Array>();
  const keep = (bytes: Uint8Array, name: string) => {
    const hash = createHash("sha256").update(bytes).digest("hex");
    blobs.set(hash, bytes);
    return {
      hash,
      name,
      size: bytes.length,
      mime: "application/x-figma",
      // Like the real port: a saved file carries a picture, the blank does not.
      hasPreview: bytes.length > 3,
    };
  };
  const port: DesignFilesPort = {
    blank: async () => keep(new Uint8Array([1, 2, 3]), "blank.fig"),
    store: async (bytes, name) => keep(bytes, name),
    ingest: async (source) => {
      if (!source.endsWith(".fig"))
        throw new Error("Можно импортировать только файлы .fig.");
      return keep(new TextEncoder().encode(source), path.basename(source));
    },
    read: async (hash) => blobs.get(hash)!,
    copyTo: async () => {},
    extractPreview: async (hash) => (blobs.get(hash)?.length ?? 0) > 3,
  };
  return port;
}
export const now = () => new Date().toISOString();
/** A clock the test moves forward. */
export function testClock(start = "2026-12-03T10:00:00.000Z") {
  let at = Date.parse(start);
  return {
    now: () => new Date(at).toISOString(),
    advance: (minutes: number) => {
      at += minutes * 60 * 1000;
    },
  };
}
export function open(directory: string, clock: () => string = now) {
  const store = openTasks(directory);
  new SqliteWorldsRepository(store.db);
  new SqliteNotesRepository(store.db);
  const design = new DesignService(
    new SqliteDesignRepository(store.db),
    memoryFiles(),
    clock,
    randomUUID,
  );
  return { store, design };
}
export const fixture = (clock?: () => string) =>
  open(path.resolve("work", "design-" + randomUUID()), clock);
export const version = (db: DatabaseSync) =>
  db.prepare("PRAGMA user_version").get()?.user_version;
export async function create(design: DesignService, title = "Screen") {
  const id = randomUUID();
  await design.create(id, title);
  return id;
}
