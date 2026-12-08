// Page side of the bundled editor's embed protocol. The
// editor runs in an iframe on room-design://editor and talks to our page with
// postMessage: we ask it to connect, open a .fig, export the open one and run
// one of its tools on it (agents); it asks us to save a .fig (Ctrl+S), for
// the image copies kept between openings and to keep new ones, and tells us
// when edits are unsaved.
export const DESIGN_EDITOR_ORIGIN = "room-design://editor";
/** The editor's address: it answers only the page origin it was given and
 *  shows the app's interface language. */
export function designEditorUrl(pageOrigin: string, language: "ru" | "en") {
  return (
    DESIGN_EDITOR_ORIGIN +
    "/?embedder=" +
    encodeURIComponent(pageOrigin) +
    "&lang=" +
    language
  );
}

type Message = {
  /** The editor's protocol marker (its own field name). */
  openpencil?: unknown;
  id?: unknown;
  method?: unknown;
  params?: Record<string, unknown> | null;
  reply?: unknown;
  result?: { file?: unknown } | null;
  error?: unknown;
  event?: unknown;
  data?: { edited?: unknown } | null;
};
/** An image copy the editor shows at a distance (see DesignImagePreview). */
export interface DesignFramePreview {
  bytes: Uint8Array;
  originalWidth: number;
  originalHeight: number;
}
export interface DesignFrameHandlers {
  /** The user saved in the editor (Ctrl+S); resolve once the file is kept. */
  onSave(bytes: Uint8Array): Promise<void>;
  /** A kept copy of the image with this SHA-256 and edge, or null. */
  onImagePreview?(
    hash: string,
    edge: number,
  ): Promise<DesignFramePreview | null>;
  /** Keeps a copy the editor made. */
  onKeepImagePreview?(
    hash: string,
    edge: number,
    preview: DesignFramePreview,
  ): Promise<void>;
  /** The open document has, or no longer has, unsaved edits. */
  onEdited(edited: boolean): void;
}
export interface DesignFrame {
  /** Waits until the editor answers (it loads for about a second). */
  connect(timeoutMs?: number): Promise<void>;
  open(bytes: Uint8Array, name: string): Promise<void>;
  /** The open document as .fig bytes; the editor then counts it as saved. */
  exportFile(): Promise<Uint8Array>;
  /** Runs one of the editor's tools on the open document (agents, MCP). */
  tool(name: string, args: Record<string, unknown>): Promise<unknown>;
  dispose(): void;
}

const CONNECT_ATTEMPT_MS = 400;

export function createDesignFrame(
  target: () => Window | null | undefined,
  handlers: DesignFrameHandlers,
  host: Window = window,
): DesignFrame {
  let next = 0,
    disposed = false;
  const pending = new Map<
    string,
    { resolve(value: unknown): void; reject(error: Error): void }
  >();
  /** The frame left its first blank page (which shares our origin): reading
   *  its address throws once it is on the editor's origin. Until then a
   *  message could not arrive, and Chromium logs every attempt. */
  const loaded = (frame: Window) => {
    try {
      return frame.location.href !== "about:blank";
    } catch {
      return true;
    }
  };
  const post = (message: object) => {
    const frame = target();
    if (frame && loaded(frame))
      frame.postMessage({ openpencil: 1, ...message }, DESIGN_EDITOR_ORIGIN);
  };
  /** A request to the editor; with `timeoutMs` it is dropped (rejected and
   *  forgotten) when no answer comes in time. */
  const call = (method: string, params: object = {}, timeoutMs?: number) =>
    new Promise<unknown>((resolve, reject) => {
      if (disposed) return reject(new Error("Редактор закрыт."));
      const id = "mw-" + ++next;
      const timer =
        timeoutMs === undefined
          ? undefined
          : setTimeout(() => {
              pending.delete(id);
              reject(new Error("Редактор дизайна не отвечает."));
            }, timeoutMs);
      pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      post({ id, method, params });
    });
  const onMessage = (e: MessageEvent) => {
    const m = e.data as Message | null;
    if (
      e.origin !== DESIGN_EDITOR_ORIGIN ||
      e.source !== target() ||
      !m ||
      m.openpencil !== 1
    )
      return;
    if (typeof m.reply === "string") {
      const request = pending.get(m.reply);
      pending.delete(m.reply);
      if (typeof m.error === "string") request?.reject(new Error(m.error));
      else request?.resolve(m.result);
    } else if (m.event === "edited" && typeof m.data?.edited === "boolean")
      handlers.onEdited(m.data.edited);
    else if (typeof m.id === "string") {
      const work = answer(String(m.method), m.params ?? {});
      const id = m.id;
      if (!work)
        return post({ reply: id, error: m.method + " is not available" });
      void work.then(
        (result) => post({ reply: id, result }),
        (error: unknown) =>
          post({
            reply: id,
            error: error instanceof Error ? error.message : String(error),
          }),
      );
    }
  };
  /** The editor's requests we answer; null for one we do not. */
  const answer = (
    method: string,
    params: Record<string, unknown>,
  ): Promise<object> | null => {
    const { file, hash, edge, preview } = params;
    if (method === "save")
      return file instanceof Blob
        ? file
            .arrayBuffer()
            .then((buffer) => handlers.onSave(new Uint8Array(buffer)))
            .then(() => ({}))
        : Promise.reject(new Error("save got bad arguments"));
    if (typeof hash !== "string" || typeof edge !== "number") return null;
    if (method === "imagePreview" && handlers.onImagePreview)
      return handlers
        .onImagePreview(hash, edge)
        .then((kept) => ({ preview: kept }));
    if (method === "keepImagePreview" && handlers.onKeepImagePreview)
      return handlers
        .onKeepImagePreview(hash, edge, preview as DesignFramePreview)
        .then(() => ({}));
    return null;
  };
  host.addEventListener("message", onMessage);
  return {
    async connect(timeoutMs = 20000) {
      const until = Date.now() + timeoutMs;
      while (!disposed) {
        // Each unanswered attempt is dropped, so waiting leaves nothing behind.
        const answered = await call("connect", {}, CONNECT_ATTEMPT_MS).then(
          () => true,
          () => false,
        );
        if (answered) return;
        if (Date.now() > until)
          throw new Error("Редактор дизайна не отвечает.");
      }
      throw new Error("Редактор закрыт.");
    },
    async open(bytes, name) {
      await call("open", {
        file: new File([bytes as BlobPart], name),
        save: true,
      });
    },
    async exportFile() {
      const result = (await call("export")) as { file?: unknown } | null;
      if (!(result?.file instanceof Blob))
        throw new Error("Редактор передал пустой файл.");
      return new Uint8Array(await result.file.arrayBuffer());
    },
    async tool(name, args) {
      const answer = (await call("tool", { name, args })) as {
        result?: unknown;
      } | null;
      return answer?.result ?? null;
    },
    dispose() {
      disposed = true;
      host.removeEventListener("message", onMessage);
      for (const request of pending.values())
        request.reject(new Error("Редактор закрыт."));
      pending.clear();
    },
  };
}
