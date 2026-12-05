import type { DesignClient } from "../contracts";
/** Renderer adapter over the preload bridge (kept replaceable for tests). */
export function createDesignClient(bridge: DesignClient): DesignClient {
  return {
    load: () => bridge.load(),
    execute: (c) => bridge.execute(c),
    create: (id, title) => bridge.create(id, title),
    file: (id) => bridge.file(id),
    save: (id, bytes) => bridge.save(id, bytes),
    versions: (id) => bridge.versions(id),
    importFiles: () => bridge.importFiles(),
    exportFile: (id) => bridge.exportFile(id),
    editorAvailable: () => bridge.editorAvailable(),
    onAgentRequest: (callback) => bridge.onAgentRequest(callback),
    agentReply: (reply) => bridge.agentReply(reply),
    imagePreview: (key) => bridge.imagePreview(key),
    keepImagePreview: (key, preview) => bridge.keepImagePreview(key, preview),
  };
}
