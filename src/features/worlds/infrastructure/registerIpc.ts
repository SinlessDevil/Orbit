import { dialog, type BrowserWindow } from "electron";
import { z } from "zod";
import type { WorldsService } from "../application/service";
export type RegisterHandler = (
  channel: string,
  handler: (...args: unknown[]) => unknown,
) => void;
export function registerWorldIpc(
  register: RegisterHandler,
  service: () => WorldsService,
  window: () => BrowserWindow,
  t: (key: string) => string,
) {
  register("worlds:load", () => service().load());
  register("worlds:execute", (command) => service().execute(command));
  register("worlds:files", async (nodeId) => {
    const id = z.string().uuid().parse(nodeId);
    const result = await dialog.showOpenDialog(window(), {
      title: t("Добавить вложения"),
      properties: ["openFile", "multiSelections"],
    });
    return result.canceled ? null : service().importFiles(id, result.filePaths);
  });
  register("worlds:drop", (nodeId, files) =>
    service().importFiles(
      z.string().uuid().parse(nodeId),
      z.array(z.string()).max(30).parse(files),
    ),
  );
  register("worlds:paste", (nodeId) =>
    service().pasteImage(z.string().uuid().parse(nodeId)),
  );
  register("worlds:open", (id) =>
    service().openAttachment(z.string().uuid().parse(id)),
  );
}
