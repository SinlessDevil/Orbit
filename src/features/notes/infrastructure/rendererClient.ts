import type { NotesClient } from "../contracts";
/** Renderer adapter over the preload bridge (kept replaceable for tests). */
export function createNotesClient(bridge: NotesClient): NotesClient {
  return {
    load: () => bridge.load(),
    execute: (c) => bridge.execute(c),
    addFiles: (id) => bridge.addFiles(id),
    dropFiles: (id, files) => bridge.dropFiles(id, files),
    pasteImage: (id) => bridge.pasteImage(id),
    openAttachment: (id) => bridge.openAttachment(id),
    versions: (id) => bridge.versions(id),
    exportMarkdown: () => bridge.exportMarkdown(),
    importMarkdown: () => bridge.importMarkdown(),
  };
}
