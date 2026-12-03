import type { WorldsClient } from "../contracts";
export function createWorldsClient(bridge: WorldsClient): WorldsClient {
  return {
    load: () => bridge.load(),
    execute: (c) => bridge.execute(c),
    addFiles: (id) => bridge.addFiles(id),
    dropFiles: (id, files) => bridge.dropFiles(id, files),
    pasteImage: (id) => bridge.pasteImage(id),
    openAttachment: (id) => bridge.openAttachment(id),
  };
}
