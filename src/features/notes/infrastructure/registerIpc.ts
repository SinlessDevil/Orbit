import { dialog, type BrowserWindow } from "electron";
import { z } from "zod";
import type { NotesService } from "../application/service";
export type RegisterHandler = (
  channel: string,
  handler: (...args: unknown[]) => unknown,
) => void;
export function registerNotesIpc(
  register: RegisterHandler,
  service: () => NotesService,
  window: () => BrowserWindow,
  t: (key: string) => string,
) {
  register("notes:load", () => service().load());
  register("notes:execute", (command) => service().execute(command));
  register("notes:files", async (noteId) => {
    const id = z.string().uuid().parse(noteId);
    const result = await dialog.showOpenDialog(window(), {
      title: t("Добавить вложения"),
      properties: ["openFile", "multiSelections"],
    });
    return result.canceled ? null : service().importFiles(id, result.filePaths);
  });
  register("notes:drop", (noteId, files) =>
    service().importFiles(
      z.string().uuid().parse(noteId),
      z.array(z.string()).max(30).parse(files),
    ),
  );
  register("notes:paste", (noteId) =>
    service().pasteImage(z.string().uuid().parse(noteId)),
  );
  register("notes:open", (id) =>
    service().openAttachment(z.string().uuid().parse(id)),
  );
}
