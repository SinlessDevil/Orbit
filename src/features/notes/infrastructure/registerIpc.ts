import { dialog, type BrowserWindow } from "electron";
import { z } from "zod";
import type { NotesService } from "../application/service";
import {
  markdownFileFinder,
  readMarkdownFiles,
  writeMarkdownExport,
} from "./markdownFiles";
export type RegisterHandler = (
  channel: string,
  handler: (...args: unknown[]) => unknown,
) => void;
export function registerNotesIpc(
  register: RegisterHandler,
  service: () => NotesService,
  window: () => BrowserWindow,
  t: (key: string) => string,
  attachmentPath: (hash: string) => string,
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
  register("notes:versions", (noteId) => service().versions(String(noteId)));
  register("notes:export-markdown", async () => {
    const result = await dialog.showOpenDialog(window(), {
      title: t("Папка для экспорта заметок"),
      properties: ["openDirectory", "createDirectory"],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const exported = service().exportMarkdown();
    const folder = await writeMarkdownExport(
      result.filePaths[0],
      exported,
      attachmentPath,
    );
    return { folder, count: exported.count };
  });
  register("notes:import-markdown", async () => {
    const result = await dialog.showOpenDialog(window(), {
      title: t("Импорт заметок из Markdown"),
      properties: ["openFile", "multiSelections"],
      filters: [{ name: "Markdown", extensions: ["md", "markdown", "txt"] }],
    });
    if (result.canceled || !result.filePaths.length) return null;
    const paths = result.filePaths.slice(0, 500);
    return service().importMarkdown(
      await readMarkdownFiles(paths),
      markdownFileFinder(paths),
    );
  });
}
