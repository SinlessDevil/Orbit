// room://library/<catalog>/<item>/<file>: serves the previews of the library
// (pictures and videos only, never the assets themselves) from inside
// data/library, with byte ranges so a <video> can seek.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { extensionOf, MEDIA_EXTENSIONS, MEDIA_TYPES } from "../domain/manifest";
import { safeRelative } from "../domain/manifestSchema";

/** The file a library URL's path names, or null when it is not a preview
 *  inside the library. A query (?v=…, which marks a replaced preview) or a
 *  fragment is not part of the file. */
export function libraryMediaFile(root: string, pathname: string) {
  let decoded: string;
  try {
    decoded = pathname
      .replace(/[?#].*$/s, "")
      .split("/")
      .map((s) => decodeURIComponent(s))
      .join("/");
  } catch {
    return null;
  }
  const relative = safeRelative(decoded);
  if (!relative || !MEDIA_EXTENSIONS.has(extensionOf(relative))) return null;
  const base = path.resolve(root),
    file = path.resolve(base, ...relative.split("/"));
  return file.startsWith(base + path.sep) ? file : null;
}

/** One byte range of a Range header ("bytes=a-b", "bytes=a-", "bytes=-n"). */
export function byteRange(header: string | null, size: number) {
  const m = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (!m[1] && !m[2]) || size === 0) return null;
  let start: number, end: number;
  if (!m[1]) {
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  }
  return start <= end && start < size ? { start, end } : null;
}

export async function serveLibraryMedia(
  root: string,
  url: URL,
  request: Request,
): Promise<Response> {
  const file = libraryMediaFile(root, url.pathname);
  const stat = file ? await fsp.stat(file).catch(() => null) : null;
  if (!file || !stat?.isFile())
    return new Response("Not found", { status: 404 });
  const type = MEDIA_TYPES[extensionOf(file)];
  const range = byteRange(request.headers.get("range"), stat.size);
  const body = (start: number, end: number) =>
    Readable.toWeb(
      fs.createReadStream(file, { start, end }),
    ) as ReadableStream<Uint8Array>;
  if (range)
    return new Response(body(range.start, range.end), {
      status: 206,
      headers: {
        "content-type": type,
        "content-length": String(range.end - range.start + 1),
        "content-range": `bytes ${range.start}-${range.end}/${stat.size}`,
        "accept-ranges": "bytes",
      },
    });
  return new Response(stat.size ? body(0, stat.size - 1) : null, {
    headers: {
      "content-type": type,
      "content-length": String(stat.size),
      "accept-ranges": "bytes",
    },
  });
}
