// macOS disk image from the packaged, signed Orbit.app, made with hdiutil
// (part of macOS): the app and a link to /Applications to drag it onto. Used
// by forge.config.cjs postMake instead of Forge's DMG maker, whose appdmg
// chain has native modules that do not build on current Node (npm then
// leaves it out silently).
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

function makeDmg({ app, out, volume }) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const stage = fs.mkdtempSync(path.join(path.dirname(out), ".dmg-"));
  try {
    // ditto keeps the bundle's signature, symlinks and extended attributes.
    execFileSync("ditto", [app, path.join(stage, path.basename(app))]);
    fs.symlinkSync("/Applications", path.join(stage, "Applications"));
    fs.rmSync(out, { force: true });
    execFileSync(
      "hdiutil",
      [
        "create",
        "-volname",
        volume,
        "-srcfolder",
        stage,
        "-format",
        "ULFO",
        out,
      ],
      { stdio: "inherit" },
    );
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
  return out;
}

module.exports = { makeDmg };
