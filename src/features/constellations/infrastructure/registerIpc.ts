import { dialog, type BrowserWindow } from "electron";
import { z } from "zod";
import type { ConstellationsService } from "../application/service";
export type RegisterHandler = (
  channel: string,
  handler: (...args: unknown[]) => unknown,
) => void;
export function registerConstellationIpc(
  register: RegisterHandler,
  service: () => ConstellationsService,
  window: () => BrowserWindow,
  t: (key: string) => string,
) {
  register("constellations:load", () => service().load());
  register("constellations:execute", (command) => service().execute(command));
  register("constellations:files", async (nodeId) => {
    const id = z.string().uuid().parse(nodeId);
    const result = await dialog.showOpenDialog(window(), {
      title: t("Добавить вложения"),
      properties: ["openFile", "multiSelections"],
    });
    return result.canceled ? null : service().importFiles(id, result.filePaths);
  });
  register("constellations:drop", (nodeId, files) =>
    service().importFiles(
      z.string().uuid().parse(nodeId),
      z.array(z.string()).max(30).parse(files),
    ),
  );
  register("constellations:paste", (nodeId) =>
    service().pasteImage(z.string().uuid().parse(nodeId)),
  );
  register("constellations:open", (id) =>
    service().openAttachment(z.string().uuid().parse(id)),
  );
}
