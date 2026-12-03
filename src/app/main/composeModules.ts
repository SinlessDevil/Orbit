import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  SqliteConstellationsRepository,
  constellationReferences,
  validateConstellationBackup,
} from "../../features/constellations/infrastructure/SqliteConstellationsRepository";
import { ConstellationsService } from "../../features/constellations/application/service";
import {
  SqliteNotesRepository,
  noteReferences,
  validateNotesBackup,
} from "../../features/notes/infrastructure/SqliteNotesRepository";
import { NotesService } from "../../features/notes/application/service";
import { LocalFileStorage } from "../../platform/files/main/LocalFileStorage";
import { taskFileReferences } from "../../features/tasks/infrastructure/fileReferences";
import type { FileReferenceSource } from "../../platform/files/main/references";
export const fileReferenceSources: readonly FileReferenceSource[] = [
  { references: taskFileReferences, validate: () => {} },
  {
    references: constellationReferences,
    validate: validateConstellationBackup,
  },
  { references: noteReferences, validate: validateNotesBackup },
];
export function composeModules(
  db: DatabaseSync,
  dataDir: string,
  log: (error: unknown) => void,
) {
  const files = new LocalFileStorage(dataDir, log),
    repository = new SqliteConstellationsRepository(db);
  return {
    files,
    constellations: new ConstellationsService(
      repository,
      files,
      randomUUID,
      () => new Date().toISOString(),
    ),
    // Created after Constellations: Notes migrate schema 2 → 3.
    notes: new NotesService(
      new SqliteNotesRepository(db),
      files,
      randomUUID,
      () => new Date().toISOString(),
    ),
  };
}
