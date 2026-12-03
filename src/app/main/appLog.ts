// Application error log in data/runtime. Bounded: when app.log passes 1 MB it
// becomes app.log.1 (replacing the older one), so the log never grows without
// limit over months of use. Logging never throws.
import fs from "node:fs";
import path from "node:path";

const LIMIT = 1024 * 1024;

export function createAppLog(runtimeDir: string) {
  const file = path.join(runtimeDir, "app.log");
  return (error: unknown) => {
    try {
      if (fs.existsSync(file) && fs.statSync(file).size > LIMIT)
        fs.renameSync(file, file + ".1");
      fs.appendFileSync(
        file,
        new Date().toISOString() +
          " " +
          String(error instanceof Error ? error.stack : error) +
          "\n",
      );
    } catch {}
  };
}
