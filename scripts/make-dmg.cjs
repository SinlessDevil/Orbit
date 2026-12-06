// macOS disk image from the packaged, signed Orbit.app, used by
// forge.config.cjs postMake (Forge's own DMG maker depends on appdmg, whose
// native modules do not build on current Node, so npm leaves it out).
//
// With dmgbuild (Python, scripts/dmg-requirements.txt) the window is laid
// out like other Mac installers: the Orbit background with an arrow and the
// first-launch hint (scripts/dmg-background.cjs), Orbit on the left, the
// Applications link on the right, no toolbar, centered on a 14" screen.
// Without it, a plain image with the same two items is made by hdiutil and a
// warning says so; CI (CI=true) requires dmgbuild.
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { LAYOUT } = require("./dmg-background.cjs");

const root = path.resolve(__dirname, "..");
const python = process.env.DMGBUILD_PYTHON || "python3";
/** Finder's title bar is part of the window bounds dmgbuild writes. */
const TITLE_BAR = 28;

const hasDmgbuild = () =>
  spawnSync(python, ["-c", "import dmgbuild"], { stdio: "ignore" }).status ===
  0;

function withDmgbuild({ app, out, volume }) {
  const spec = {
    title: volume,
    icon: path.join(root, "assets", "app.icns"),
    // background@2x.png next to it is picked up for Retina screens.
    background: path.join(root, "assets", "dmg", "background.png"),
    "icon-size": LAYOUT.iconSize,
    "text-size": 13,
    window: {
      position: { x: 426, y: 240 },
      size: { width: LAYOUT.width, height: LAYOUT.height + TITLE_BAR },
    },
    format: "ULFO",
    contents: [
      { type: "file", path: app, ...LAYOUT.app },
      {
        type: "link",
        path: "/Applications",
        name: "Applications",
        ...LAYOUT.applications,
      },
    ],
  };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-dmg-"));
  try {
    const file = path.join(dir, "spec.json");
    fs.writeFileSync(file, JSON.stringify(spec, null, 2));
    execFileSync(python, ["-m", "dmgbuild", "-s", file, volume, out], {
      stdio: "inherit",
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function withHdiutil({ app, out, volume }) {
  const stage = fs.mkdtempSync(path.join(path.dirname(out), ".dmg-"));
  try {
    // ditto keeps the bundle's signature, symlinks and extended attributes.
    execFileSync("ditto", [app, path.join(stage, path.basename(app))]);
    fs.symlinkSync("/Applications", path.join(stage, "Applications"));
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
}

function makeDmg(options) {
  fs.mkdirSync(path.dirname(options.out), { recursive: true });
  fs.rmSync(options.out, { force: true });
  if (hasDmgbuild()) withDmgbuild(options);
  else if (process.env.CI)
    throw new Error(
      "dmgbuild is missing: pip install -r scripts/dmg-requirements.txt",
    );
  else {
    console.warn(
      "dmgbuild not found: making a plain disk image without the background " +
        "(pip install -r scripts/dmg-requirements.txt for the full one)",
    );
    withHdiutil(options);
  }
  return options.out;
}

module.exports = { makeDmg };
