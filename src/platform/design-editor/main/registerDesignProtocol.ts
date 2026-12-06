// room-design:// — the bundled design editor (a build of the open-source
// open-source web editor) on an origin of its own. It gets no preload bridge and
// no Node.js; its CSP allows nothing outside its own files, so fonts, AI,
// cloud and collaboration cannot reach the network. The app page talks to it
// only through postMessage (the editor's embed protocol).
import { app, net, protocol } from "electron";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const DESIGN_SCHEME = "room-design";
export const DESIGN_SCHEME_PRIVILEGES = {
  scheme: DESIGN_SCHEME,
  privileges: {
    standard: true,
    secure: true,
    supportFetchAPI: true,
    stream: true,
    codeCache: true,
  },
};

export const DESIGN_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  "connect-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors room://app",
].join("; ");

/** Folder of the built editor: next to the app, or overridden for tests. */
export function designEditorDir() {
  return (
    process.env.MYWORKSPACE_DESIGN_EDITOR_DIR ||
    path.join(app.getAppPath(), "design-editor")
  );
}

export function registerDesignProtocol(log: (error: unknown) => void) {
  const notFound = () => new Response("Not found", { status: 404 });
  protocol.handle(DESIGN_SCHEME, async (request) => {
    try {
      const u = new URL(request.url);
      if (u.hostname !== "editor") return notFound();
      const base = designEditorDir();
      let file = path.resolve(base, "." + decodeURIComponent(u.pathname));
      if (!file.startsWith(base + path.sep) && file !== base) return notFound();
      // A single-page app: unknown paths without an extension load index.html.
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
        if (path.extname(file)) return notFound();
        file = path.join(base, "index.html");
      }
      const response = await net.fetch(pathToFileURL(file).href);
      const headers = new Headers(response.headers);
      headers.set("Content-Security-Policy", DESIGN_CSP);
      if (file.endsWith(".wasm"))
        headers.set("Content-Type", "application/wasm");
      return new Response(response.body, { status: response.status, headers });
    } catch (e) {
      log(e);
      return notFound();
    }
  });
}
