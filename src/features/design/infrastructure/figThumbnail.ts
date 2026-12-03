// The picture a .fig file carries: a .fig is a ZIP with canvas.fig,
// meta.json and thumbnail.png, which the editor renders on every save. The
// PNG is decoded and re-encoded by Electron, so only a real image reaches the
// shared previews; the blank document's 1×1 placeholder counts as none.
import { nativeImage } from "electron";
import * as yauzl from "yauzl";

const ENTRY = "thumbnail.png";
const MAX_ENTRY = 8 * 1024 * 1024;
const PREVIEW_WIDTH = 560;

function readEntry(file: string): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    yauzl.open(
      file,
      { lazyEntries: true, validateEntrySizes: true },
      (error, zip) => {
        if (error || !zip) return resolve(null); // not a ZIP: no picture
        const done = (value: Buffer | null) => {
          zip.close();
          resolve(value);
        };
        zip.on("error", reject);
        zip.on("end", () => done(null));
        zip.on("entry", (entry: yauzl.Entry) => {
          if (entry.fileName !== ENTRY) return zip.readEntry();
          if (entry.uncompressedSize > MAX_ENTRY) return done(null);
          zip.openReadStream(entry, (streamError, stream) => {
            if (streamError || !stream) return reject(streamError);
            const parts: Buffer[] = [];
            stream.on("data", (part: Buffer) => parts.push(part));
            stream.on("error", reject);
            stream.on("end", () => done(Buffer.concat(parts)));
          });
        });
        zip.readEntry();
      },
    );
  });
}

/** PNG preview of a stored .fig, or null when it carries no picture. */
export async function figThumbnail(file: string): Promise<Buffer | null> {
  const bytes = await readEntry(file);
  if (!bytes) return null;
  const image = nativeImage.createFromBuffer(bytes);
  const size = image.getSize();
  if (image.isEmpty() || size.width < 8 || size.height < 8) return null;
  return image
    .resize({ width: Math.min(PREVIEW_WIDTH, size.width), quality: "good" })
    .toPNG();
}
