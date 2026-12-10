// room:// protocol: room://app/* serves the built renderer from dist/,
// room://media/<sha256>[?preview=1] serves stored images (originals or
// previews) and the PNG previews made for other files (design .fig pictures),
// room://library/* the previews of the Resources library.
import { app, net, protocol } from "electron";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  HASH_PATTERN,
  IMAGE_MIMES,
} from "../../platform/files/main/LocalFileStorage";

export const APP_SCHEME_PRIVILEGES = {
  scheme: "room",
  privileges: {
    standard: true,
    secure: true,
    supportFetchAPI: true,
    corsEnabled: true,
    stream: true,
  },
};

export function registerAppProtocol(deps: {
  dataDir: string;
  /** Shared blob metadata lookup (file storage), undefined if unknown. */
  blob: (hash: string) => { mime: string; hasPreview: boolean } | undefined;
  /** room://library/…: previews of the Resources library (features/resources). */
  library: (url: URL, request: Request) => Promise<Response>;
  log: (error: unknown) => void;
}) {
  const notFound = () => new Response("Not found", { status: 404 });
  const serve = (file: string) => net.fetch(pathToFileURL(file).href);
  protocol.handle("room", async (request) => {
    try {
      const u = new URL(request.url);
      if (u.hostname === "library") return await deps.library(u, request);
      if (u.hostname === "media") {
        const hash = u.pathname.slice(1).replace(/\.png$/, "");
        if (!HASH_PATTERN.test(hash)) return notFound();
        const blob = deps.blob(hash);
        if (!blob) return notFound();
        const preview =
          u.searchParams.get("preview") === "1" && blob.hasPreview;
        // Originals are served only for images; previews are our own PNGs.
        if (!preview && !IMAGE_MIMES.has(blob.mime)) return notFound();
        return serve(
          path.join(
            deps.dataDir,
            preview ? "previews" : "attachments",
            hash + (preview ? ".png" : ""),
          ),
        );
      }
      if (u.hostname !== "app") return notFound();
      const base = path.join(app.getAppPath(), "dist"),
        file = path.resolve(base, "." + decodeURIComponent(u.pathname));
      if (
        !file.startsWith(base + path.sep) ||
        !fs.existsSync(file) ||
        !fs.statSync(file).isFile()
      )
        return notFound();
      return serve(file);
    } catch (e) {
      deps.log(e);
      return notFound();
    }
  });
}
