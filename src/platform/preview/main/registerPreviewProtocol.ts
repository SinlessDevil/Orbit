// Serves previewable HTML attachments on room-preview://html/<sha256>.
// The renderer shows them in a sandboxed iframe (scripts, opaque origin, no
// access to the app); this handler adds a strict CSP and serves nothing else.
import { protocol } from "electron";
import fsp from "node:fs/promises";
import path from "node:path";
import { PREVIEW_CSP, PREVIEW_SCHEME } from "../contracts";

const HASH = /^[a-f0-9]{64}$/;

export function registerPreviewProtocol(deps: {
  dataDir: string;
  /** True only if some attachment with an .html name references this blob. */
  isPreviewable: (hash: string) => boolean;
  log: (error: unknown) => void;
}) {
  const notFound = () => new Response("Not found", { status: 404 });
  protocol.handle(PREVIEW_SCHEME, async (request) => {
    try {
      const url = new URL(request.url),
        hash = url.pathname.slice(1);
      if (
        url.hostname !== "html" ||
        !HASH.test(hash) ||
        !deps.isPreviewable(hash)
      )
        return notFound();
      const body = await fsp.readFile(
        path.join(deps.dataDir, "attachments", hash),
      );
      return new Response(body, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy": PREVIEW_CSP,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store",
        },
      });
    } catch (error) {
      deps.log(error);
      return notFound();
    }
  });
}
