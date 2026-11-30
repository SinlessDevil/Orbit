// Test adapter: opens the Tasks system on an isolated data directory.
import { openWorkspaceDatabase } from "../../src/app/main/openWorkspaceDatabase";
import { createTasksService } from "../../src/features/tasks/infrastructure/createTasksService";

export function openTasks(dataDir: string) {
  const db = openWorkspaceDatabase(dataDir);
  const service = createTasksService(db);
  return {
    db,
    service,
    apply: (operation: string, input: unknown) =>
      service.apply(operation, input),
    snapshot: () => service.snapshot(),
    close: () => db.close(),
    addAttachment: (
      cardId: string,
      hash: string,
      name: string,
      size: number,
      mime: string,
      hasPreview: boolean,
    ) => service.addAttachment(cardId, { hash, name, size, mime, hasPreview }),
  };
}
export type OpenTasks = ReturnType<typeof openTasks>;
