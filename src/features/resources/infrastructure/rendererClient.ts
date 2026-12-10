import type { ResourcesClient } from "../contracts";
/** Renderer adapter over the preload bridge (kept replaceable for tests). */
export function createResourcesClient(
  bridge: ResourcesClient,
): ResourcesClient {
  return {
    load: () => bridge.load(),
    refresh: () => bridge.refresh(),
    execute: (command) => bridge.execute(command),
    releaseImages: () => bridge.releaseImages(),
    files: (catalogId, itemId) => bridge.files(catalogId, itemId),
    pick: (kind) => bridge.pick(kind),
    createItem: (input) => bridge.createItem(input),
    replaceMedia: (catalogId, itemId, role, token) =>
      bridge.replaceMedia(catalogId, itemId, role, token),
    instruction: (catalogId) => bridge.instruction(catalogId),
    reveal: (catalogId, itemId) => bridge.reveal(catalogId, itemId),
  };
}
