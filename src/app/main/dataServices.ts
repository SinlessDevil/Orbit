// The data services Settings use (main process): disk usage by category,
// cleanup of unused files, history and cache, backup deletion, and removing a
// section's archive or all of its data through the section's own command.
// The composition root passes the live database and services (they are
// replaced on restore, so they are read through functions).
import type { DatabaseSync } from "node:sqlite";
import type { DataSection } from "../../platform/files/contracts";
import { dataUsage } from "../../platform/files/main/dataUsage";
import {
  clearCache,
  clearHistory,
  deleteBackups,
  removeSectionData,
  type RemovalKind,
} from "../../platform/files/main/dataMaintenance";
import {
  removeUnusedFiles,
  storageStats,
} from "../../platform/files/main/storageMaintenance";
import type { TasksService } from "../../features/tasks/application/TasksService";
import {
  dataUsageSources,
  fileReferenceSources,
  type composeModules,
} from "./composeModules";

export function createDataServices(deps: {
  dataDir: string;
  db: () => DatabaseSync;
  tasks: () => TasksService;
  modules: () => ReturnType<typeof composeModules>;
  writeBackup: (destination: string) => Promise<void>;
}) {
  const storage = () => ({
    dataDir: deps.dataDir,
    db: deps.db(),
    sources: fileReferenceSources,
  });
  const maintenance = () => ({
    dataDir: deps.dataDir,
    db: deps.db(),
    references: fileReferenceSources,
    sources: dataUsageSources,
  });
  const command = (kind: RemovalKind) =>
    kind === "archive" ? ("archive.purge" as const) : ("data.clear" as const);
  /** Each section's own command for its archive or all of its data. */
  const removals = () => {
    const m = deps.modules();
    return [
      {
        section: "tasks",
        remove: (k) => void deps.tasks().apply(command(k), {}),
      },
      {
        section: "notes",
        remove: (k) => void m.notes.execute({ type: command(k) }),
      },
      {
        section: "worlds",
        remove: (k) => void m.worlds.execute({ type: command(k) }),
      },
      {
        section: "design",
        remove: (k) => void m.design.execute({ type: command(k) }),
      },
    ] satisfies { section: DataSection; remove: (k: RemovalKind) => void }[];
  };
  return {
    stats: () => {
      const m = deps.modules();
      return storageStats(
        storage(),
        deps.tasks().snapshot().attachments.length +
          m.worlds.load().attachments.length +
          m.notes.load().attachments.length +
          m.design.load().documents.length,
      );
    },
    removeUnusedFiles: () => removeUnusedFiles(storage()),
    dataUsage: () => dataUsage({ ...storage(), sources: dataUsageSources }),
    clearHistory: async () => {
      await clearHistory(maintenance());
    },
    clearCache: async () => {
      await clearCache(maintenance(), deps.modules().makePreview);
    },
    deleteBackups: (names: string[]) => deleteBackups(deps.dataDir, names),
    removeData: (kind: RemovalKind, sections: DataSection[]) =>
      removeSectionData(
        {
          ...maintenance(),
          writeBackup: deps.writeBackup,
          stamp: new Date().toISOString().replace(/[:.]/g, "-"),
          removals: removals(),
        },
        kind,
        sections,
      ),
  };
}
