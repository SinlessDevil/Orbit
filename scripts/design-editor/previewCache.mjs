// Image copies kept between openings. Before decoding an original for a small
// copy, the editor asks the page for one it kept, by the SHA-256 of the
// image's bytes (computed here, so a copy always matches its image) and the
// copy's edge; a copy it makes goes to the page to keep. MyWorkspace stores
// them in its data folder (imagePreviewCache.ts); the frame still has no
// disk, bridge or network. Without an answer from the page it decodes as
// before.

export function applyPreviewCache(ed) {
  ed.change("embed protocol: kept image copies");
  ed.edit("packages/embed/src/protocol.ts", [
    [
      "  save: { params: v.object({ file: fileSchema }), result: noResultSchema }\n",
      "  save: { params: v.object({ file: fileSchema }), result: noResultSchema },\n" +
        "  /** MyWorkspace: a kept small copy of the image with this SHA-256, or null. */\n" +
        "  imagePreview: {\n" +
        "    params: v.object({ hash: v.string(), edge: v.number() }),\n" +
        "    result: v.object({ preview: v.nullable(imagePreviewSchema) })\n" +
        "  },\n" +
        "  /** MyWorkspace: keeps a small copy the frame made, for the next opening. */\n" +
        "  keepImagePreview: {\n" +
        "    params: v.object({ hash: v.string(), edge: v.number(), preview: imagePreviewSchema }),\n" +
        "    result: noResultSchema\n" +
        "  }\n",
    ],
    [
      "const noResultSchema = v.optional(v.object({}), {})\n",
      "const noResultSchema = v.optional(v.object({}), {})\n" +
        "const imagePreviewSchema = v.object({\n" +
        "  bytes: v.instance(Uint8Array),\n" +
        "  originalWidth: v.number(),\n" +
        "  originalHeight: v.number()\n" +
        "})\n",
    ],
  ]);

  ed.change("image previews: kept copies first");
  ed.edit("packages/vue/src/canvas/surface/image-preview.ts", [
    [
      "import type { ImagePreviewDecoder } from '@open-pencil/core/canvas'\n",
      "import type { ImagePreview, ImagePreviewDecoder } from '@open-pencil/core/canvas'\n\n" +
        "/** MyWorkspace: small copies kept outside the frame, by the image's SHA-256 and edge. */\n" +
        "export interface ImagePreviewStore {\n" +
        "  load(hash: string, edge: number): Promise<ImagePreview | null>\n" +
        "  keep(hash: string, edge: number, preview: ImagePreview): Promise<void>\n" +
        "}\n" +
        "let previewStore: ImagePreviewStore | null = null\n" +
        "/** MyWorkspace: where decoders look for kept copies first; null stops it. */\n" +
        "export function setImagePreviewStore(store: ImagePreviewStore | null) {\n" +
        "  previewStore = store\n" +
        "}\n" +
        "const imageHashes = new WeakMap<Uint8Array, Promise<string>>()\n" +
        "function imageHash(source: Uint8Array, data: Uint8Array<ArrayBuffer>): Promise<string> {\n" +
        "  let hash = imageHashes.get(source)\n" +
        "  if (!hash) {\n" +
        "    hash = crypto.subtle\n" +
        "      .digest('SHA-256', data)\n" +
        "      .then((d) => Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join(''))\n" +
        "    imageHashes.set(source, hash)\n" +
        "  }\n" +
        "  return hash\n" +
        "}\n",
    ],
    [
      "          : source.slice()\n",
      "          : source.slice()\n" +
        "      const store = previewStore\n" +
        "      const hash = store ? await imageHash(source, data).catch(() => null) : null\n" +
        "      if (store && hash) {\n" +
        "        const kept = await store.load(hash, edge).catch(() => null)\n" +
        "        if (kept) return kept\n" +
        "      }\n" +
        "      const made = await decodePreview(data, edge)\n" +
        "      if (store && hash) void store.keep(hash, edge, made).catch(() => undefined)\n" +
        "      return made\n" +
        "    },\n" +
        "    destroy() {\n" +
        "      disposed = true\n" +
        "    }\n" +
        "  }\n" +
        "  async function decodePreview(data: Uint8Array<ArrayBuffer>, edge: number): Promise<ImagePreview> {\n",
    ],
    [
      "        bitmap.close()\n      }\n    },\n    destroy() {\n      disposed = true\n    }\n  }\n}\n",
      "        bitmap.close()\n      }\n  }\n}\n",
    ],
  ]);
  ed.edit("packages/vue/src/canvas/surface/index.ts", [
    [
      "export { useCanvas } from './use'\n",
      "export { useCanvas } from './use'\n" +
        "export { setImagePreviewStore, type ImagePreviewStore } from './image-preview'\n",
    ],
  ]);

  ed.change("embedder keeps image copies with the page");
  ed.edit("src/app/document/io/embedder.ts", [
    [
      "import { serveEmbedder, type EmbedListener, type EmbedPeer } from '@open-pencil/embed'\n",
      "import { serveEmbedder, type EmbedListener, type EmbedPeer } from '@open-pencil/embed'\n" +
        "import { setImagePreviewStore } from '@open-pencil/vue/canvas/surface'\n",
    ],
    [
      "  return () => {\n    stopped = true\n",
      "  // MyWorkspace: the page keeps the image copies between openings.\n" +
        "  setImagePreviewStore({\n" +
        "    load: async (hash, edge) =>\n" +
        "      (await connection.request('imagePreview', { hash, edge })).preview,\n" +
        "    keep: async (hash, edge, preview) => {\n" +
        "      await connection.request('keepImagePreview', { hash, edge, preview })\n" +
        "    }\n" +
        "  })\n\n" +
        "  return () => {\n    stopped = true\n    setImagePreviewStore(null)\n",
    ],
  ]);
}
