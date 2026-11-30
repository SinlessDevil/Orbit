import { randomUUID } from "node:crypto";
import type { TasksStore } from "../../features/tasks/infrastructure/SqliteTasksStore";
import {
  SqliteConstellationsRepository,
  constellationReferences,
  validateConstellationBackup,
} from "../../features/constellations/infrastructure/SqliteConstellationsRepository";
import { ConstellationsService } from "../../features/constellations/application/service";
import { LocalFileStorage } from "../../platform/files/main/LocalFileStorage";
import { taskFileReferences } from "../../features/tasks/infrastructure/fileReferences";
import type { FileReferenceSource } from "../../platform/files/main/references";
export const fileReferenceSources: readonly FileReferenceSource[] = [
  { references: taskFileReferences, validate: () => {} },
  {
    references: constellationReferences,
    validate: validateConstellationBackup,
  },
];
export function composeModules(
  store: TasksStore,
  dataDir: string,
  log: (error: unknown) => void,
) {
  const files = new LocalFileStorage(dataDir, log),
    repository = new SqliteConstellationsRepository(store.db);
  return {
    files,
    constellations: new ConstellationsService(
      repository,
      files,
      randomUUID,
      () => new Date().toISOString(),
    ),
  };
}
