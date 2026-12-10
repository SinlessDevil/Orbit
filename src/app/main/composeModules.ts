import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  SqliteWorldsRepository,
  worldReferences,
  validateWorldBackup,
} from "../../features/worlds/infrastructure/SqliteWorldsRepository";
import { WorldsService } from "../../features/worlds/application/service";
import {
  SqliteNotesRepository,
  noteReferences,
  validateNotesBackup,
} from "../../features/notes/infrastructure/SqliteNotesRepository";
import { NotesService } from "../../features/notes/application/service";
import {
  SqliteDesignRepository,
  designReferences,
  validateDesignBackup,
} from "../../features/design/infrastructure/SqliteDesignRepository";
import { DesignService } from "../../features/design/application/service";
import { createDesignFiles } from "../../features/design/infrastructure/designFiles";
import path from "node:path";
import { ResourcesService } from "../../features/resources/application/service";
import { createLibraryStore } from "../../features/resources/infrastructure/fsLibraryStore";
import { LIBRARY_FOLDER } from "../../features/resources/contracts";
import { LocalFileStorage } from "../../platform/files/main/LocalFileStorage";
import { taskFileReferences } from "../../features/tasks/infrastructure/fileReferences";
import type { FileReferenceSource } from "../../platform/files/main/references";
import type { DataUsageSource } from "../../platform/files/main/dataUsage";
import { tasksDataUsage } from "../../features/tasks/infrastructure/dataUsage";
import { notesDataUsage } from "../../features/notes/infrastructure/dataUsage";
import { worldsDataUsage } from "../../features/worlds/infrastructure/dataUsage";
import { designDataUsage } from "../../features/design/infrastructure/dataUsage";
export const fileReferenceSources: readonly FileReferenceSource[] = [
  { references: taskFileReferences, validate: () => {} },
  {
    references: worldReferences,
    validate: validateWorldBackup,
  },
  { references: noteReferences, validate: validateNotesBackup },
  { references: designReferences, validate: validateDesignBackup },
];
/** Each section's files by category, archive and history (Settings, Data). */
export const dataUsageSources: readonly DataUsageSource[] = [
  tasksDataUsage,
  notesDataUsage,
  worldsDataUsage,
  designDataUsage,
];
export function composeModules(
  db: DatabaseSync,
  dataDir: string,
  log: (error: unknown) => void,
  /** The bundled editor's empty document. */
  blankDesign: () => string,
  /** The interface language (a new catalog's starter instruction). */
  language: () => "ru" | "en",
) {
  const files = new LocalFileStorage(dataDir, log),
    repository = new SqliteWorldsRepository(db),
    designFiles = createDesignFiles(files, dataDir, blankDesign, log);
  return {
    files,
    /** Rebuilds a stored file's preview: images here, .fig pictures in Design. */
    makePreview: async (hash: string, mime: string) =>
      (await files.imagePreview(hash, mime)) ||
      (mime === "application/x-figma" && designFiles.extractPreview(hash)),
    worlds: new WorldsService(repository, files, randomUUID, () =>
      new Date().toISOString(),
    ),
    // Created after Worlds: Notes migrate schema 2 → 3.
    notes: new NotesService(
      new SqliteNotesRepository(db),
      files,
      randomUUID,
      () => new Date().toISOString(),
    ),
    // Created after Notes: Design migrates schema 4 → 5.
    design: new DesignService(
      new SqliteDesignRepository(db),
      designFiles,
      () => new Date().toISOString(),
      randomUUID,
    ),
    // Folders under data/library; no tables, not part of backups.
    resources: new ResourcesService(
      createLibraryStore(path.join(dataDir, LIBRARY_FOLDER)),
      language,
    ),
  };
}
