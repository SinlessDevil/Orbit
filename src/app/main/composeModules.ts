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
import { LocalFileStorage } from "../../platform/files/main/LocalFileStorage";
import { taskFileReferences } from "../../features/tasks/infrastructure/fileReferences";
import type { FileReferenceSource } from "../../platform/files/main/references";
export const fileReferenceSources: readonly FileReferenceSource[] = [
  { references: taskFileReferences, validate: () => {} },
  {
    references: worldReferences,
    validate: validateWorldBackup,
  },
  { references: noteReferences, validate: validateNotesBackup },
  { references: designReferences, validate: validateDesignBackup },
];
export function composeModules(
  db: DatabaseSync,
  dataDir: string,
  log: (error: unknown) => void,
  /** The bundled editor's empty document. */
  blankDesign: () => string,
) {
  const files = new LocalFileStorage(dataDir, log),
    repository = new SqliteWorldsRepository(db);
  return {
    files,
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
      createDesignFiles(files, dataDir, blankDesign, log),
      () => new Date().toISOString(),
      randomUUID,
    ),
  };
}
