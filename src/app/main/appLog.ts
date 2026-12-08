// Application error log in data/runtime. Bounded: when app.log passes 1 MB it
// becomes app.log.1 (replacing the older one), so the log never grows without
// limit over months of use. Logging never throws. Errors are written with
// their stack, other objects (crash details, renderer reports) as JSON.
import fs from "node:fs";
import path from "node:path";

const LIMIT = 1024 * 1024;

function entryText(error: unknown) {
  if (error instanceof Error) return String(error.stack || error);
  if (error && typeof error === "object") {
    try {
      return JSON.stringify(error);
    } catch {}
  }
  return String(error);
}

export function createAppLog(runtimeDir: string) {
  const file = path.join(runtimeDir, "app.log");
  return (error: unknown) => {
    try {
      if (fs.existsSync(file) && fs.statSync(file).size > LIMIT)
        fs.renameSync(file, file + ".1");
      fs.appendFileSync(
        file,
        new Date().toISOString() + " " + entryText(error) + "\n",
      );
    } catch {}
  };
}
