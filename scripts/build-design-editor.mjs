// Builds the design editor bundled with MyWorkspace: the open-source
// open-source web editor (MIT license, kept as LICENSE-OpenPencil.txt) at a
// pinned release, with MyWorkspace's changes, into design-editor/ (gitignored,
// packaged with the EXE). Needs Git, npm and Bun (`npm i -g bun@1.4.4`); no
// Rust: the one Rust-built module comes from the release's npm package.
// Usage: npm run build:design-editor
// Before moving to a newer editor release: `node scripts/build-design-editor.mjs
// --check <tag>` applies our changes to that release in work/op-check and
// lists every change whose anchor is gone (nothing is built).
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const TAG = "v0.18.0-beta.1",
  COMMIT = "5ab8ae19f",
  VERSION = TAG.slice(1),
  root = path.resolve(import.meta.dirname, ".."),
  checkout = path.join(root, "work", "op"),
  out = path.join(root, "design-editor");

function run(command, args, options = {}) {
  console.log("> " + command + " " + args.join(" "));
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    ...options,
  });
  if (result.status !== 0)
    throw new Error(
      command + " " + args[0] + " failed (" + result.status + ")",
    );
}

/** Clones (or updates) a shallow checkout of one release tag. */
function checkoutTag(dir, tag) {
  if (!fs.existsSync(path.join(dir, ".git")))
    run("git", [
      "clone",
      "--depth",
      "1",
      "--branch",
      tag,
      "https://github.com/open-pencil/open-pencil.git",
      dir,
    ]);
  run("git", ["-C", dir, "fetch", "--depth", "1", "origin", "tag", tag]);
  run("git", ["-C", dir, "checkout", "-q", "-f", tag]);
  run("git", ["-C", dir, "clean", "-q", "-f", "-d", "--", "src"]);
}

const checkAt = process.argv.indexOf("--check");
if (checkAt >= 0) {
  const tag = process.argv[checkAt + 1] || TAG,
    dir = path.join(root, "work", "op-check");
  checkoutTag(dir, tag);
  const { applyChanges } = await import("./design-editor/changes.mjs");
  const failures = applyChanges(dir, { check: true });
  if (failures.length === 0) {
    console.log("All MyWorkspace changes apply to " + tag + ".");
    process.exit(0);
  }
  console.log(failures.length + " anchors not found in " + tag + ":");
  for (const failure of failures) console.log("  " + failure);
  process.exit(1);
}

// Bun: the real executable must be on PATH (the editor's scripts call it).
const npmPrefix = execFileSync("npm", ["prefix", "-g"], {
  shell: true,
  encoding: "utf8",
}).trim();
// Global packages: <prefix>\node_modules and commands in <prefix> on Windows,
// <prefix>/lib/node_modules and <prefix>/bin on macOS and Linux.
const windows = process.platform === "win32",
  globalModules = windows
    ? path.join(npmPrefix, "node_modules")
    : path.join(npmPrefix, "lib", "node_modules"),
  globalBin = windows ? npmPrefix : path.join(npmPrefix, "bin");
const bunDir = path.join(globalModules, "bun", "bin");
if (
  !fs.existsSync(path.join(bunDir, "bun.exe")) &&
  !fs.existsSync(path.join(bunDir, "bun"))
)
  throw new Error("Bun is not installed. Run: npm i -g bun@1.4.4");
const env = {
  ...process.env,
  PATH: bunDir + path.delimiter + globalBin + path.delimiter + process.env.PATH,
  MYWORKSPACE_PREBUILT_WASM: "1",
  VITE_OPENPENCIL_CLOUD: "off",
  VITE_MYWORKSPACE: "1",
};

// 1. Pinned source.
checkoutTag(checkout, TAG);
const head = execFileSync("git", ["-C", checkout, "rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
if (!head.startsWith(COMMIT))
  throw new Error("Unexpected editor commit " + head);

// 2. MyWorkspace changes (see scripts/design-editor/changes.mjs).
const { applyChanges } = await import("./design-editor/changes.mjs");
applyChanges(checkout);

// 3. The Rust-built html-engine module, taken from the same release on npm.
const pack = path.join(root, "work", "op-npm");
fs.mkdirSync(pack, { recursive: true });
run("npm", ["pack", "@open-pencil/html-engine@" + VERSION, "--silent"], {
  cwd: pack,
});
const tgz = path.join(pack, "open-pencil-html-engine-" + VERSION + ".tgz"),
  unpacked = path.join(pack, "html-engine");
fs.rmSync(unpacked, { recursive: true, force: true });
fs.mkdirSync(unpacked);
// Relative paths: GNU tar reads "A:" as a remote host.
run("tar", ["-xzf", path.basename(tgz), "-C", "html-engine"], { cwd: pack });
fs.cpSync(
  path.join(unpacked, "package", "wasm"),
  path.join(checkout, "packages", "html-engine", "wasm"),
  { recursive: true },
);

// 4. Build.
run("bun", ["install"], { cwd: checkout, env });
run("bun", ["run", "build:packages"], { cwd: checkout, env });
run("bun", ["x", "vite", "build"], { cwd: checkout, env });

// 5. An empty document for "New design", on a dark page (Orbit gray-03,
// #121722) instead of Figma's light #F5F5F5.
const blankScript = path.join(checkout, "myworkspace-blank.ts");
fs.writeFileSync(
  blankScript,
  [
    "import { SceneGraph } from '@open-pencil/scene-graph'",
    "import { exportFigFile } from '@open-pencil/core/io/formats/fig'",
    "import { setPageBackgrounds } from '@open-pencil/core/figma-api'",
    "const graph = new SceneGraph()",
    "const color = { r: 0x12 / 255, g: 0x17 / 255, b: 0x22 / 255, a: 1 }",
    "for (const page of graph.getPages())",
    "  setPageBackgrounds(graph, page, [",
    "    { type: 'SOLID', color, opacity: 1, visible: true, blendMode: 'NORMAL' }",
    "  ])",
    "await Bun.write(process.argv[2], await exportFigFile(graph))",
  ].join("\n"),
);
run("bun", ["run", blankScript, path.join(checkout, "dist", "blank.fig")], {
  cwd: checkout,
  env,
});

// 6. The editor tools agents may run on a design (MCP design_edit), with
// their argument schemas (src/features/design/infrastructure/editorAgent.ts).
const { TOOLS_MANIFEST_SCRIPT } = await import("./design-editor/agents.mjs");
const toolsScript = path.join(checkout, "myworkspace-agent-tools.ts");
fs.writeFileSync(toolsScript, TOOLS_MANIFEST_SCRIPT);
run(
  "bun",
  ["run", toolsScript, path.join(checkout, "dist", "agent-tools.json")],
  { cwd: checkout, env },
);

// 7. Into design-editor/, with the license and a build stamp.
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(checkout, "dist"), out, { recursive: true });
for (const name of ["sw.js", "_redirects", "demo.fig"])
  fs.rmSync(path.join(out, name), { force: true });
fs.copyFileSync(
  path.join(checkout, "LICENSE"),
  path.join(out, "LICENSE-OpenPencil.txt"),
);
fs.writeFileSync(
  path.join(out, "BUILD.json"),
  JSON.stringify(
    {
      tag: TAG,
      commit: head,
      builtAt: new Date().toISOString(),
    },
    null,
    2,
  ),
);
console.log("Design editor built into " + out);
