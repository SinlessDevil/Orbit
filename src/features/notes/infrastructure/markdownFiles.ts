// File side of the Markdown transfer (main process): writes an export into a
// new folder inside the one the user chose, reads picked Markdown files and
// finds the local images/files they reference.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type { MarkdownExport } from "../application/markdownTransfer";

const MAX_FILE = 5 * 1024 * 1024;

/** A new folder name that does not exist yet in `parent`. */
function freshFolder(parent: string, base: string) {
  let folder = path.join(parent, base),
    n = 2;
  while (fs.existsSync(folder))
    folder = path.join(parent, base + " (" + n++ + ")");
  return folder;
}
/** Resolves a relative path inside root; throws if it would leave it. */
function inside(root: string, relative: string) {
  const full = path.resolve(root, relative);
  if (!full.startsWith(path.resolve(root) + path.sep))
    throw new Error("Некорректный путь в экспорте.");
  return full;
}

export async function writeMarkdownExport(
  parent: string,
  exported: MarkdownExport,
  attachmentPath: (hash: string) => string,
) {
  const folder = freshFolder(
    parent,
    "MyWorkspace notes " + new Date().toISOString().slice(0, 10),
  );
  await fsp.mkdir(folder, { recursive: true });
  for (const f of exported.files) {
    const target = inside(folder, f.path);
    await fsp.mkdir(path.dirname(target), { recursive: true });
    await fsp.writeFile(target, f.content, "utf8");
  }
  for (const c of exported.copies) {
    const target = inside(folder, c.path);
    await fsp.mkdir(path.dirname(target), { recursive: true });
    await fsp.copyFile(attachmentPath(c.hash), target);
  }
  return folder;
}

/** Reads picked Markdown files (UTF-8, at most 5 MB each). */
export async function readMarkdownFiles(paths: string[]) {
  const sources = [];
  for (const p of paths) {
    const stat = await fsp.stat(p);
    if (!stat.isFile() || stat.size > MAX_FILE)
      throw new Error("Файл слишком большой (больше 5 МБ) или недоступен.");
    sources.push({
      name: path.basename(p),
      text: await fsp.readFile(p, "utf8"),
    });
  }
  return sources;
}

/** Finds a file a Markdown file refers to, next to that file. */
export function markdownFileFinder(paths: string[]) {
  return (index: number, reference: string) => {
    const base = path.dirname(paths[index]);
    const candidate = path.isAbsolute(reference)
      ? reference
      : path.resolve(base, reference.replace(/^\.\//, ""));
    try {
      return fs.statSync(candidate).isFile() ? candidate : null;
    } catch {
      return null;
    }
  };
}
