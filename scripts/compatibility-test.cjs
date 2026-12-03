const { _electron } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pipeline } = require("node:stream/promises");
const { build } = require("esbuild");
const yazl = require("yazl");
const root = path.resolve(__dirname, ".."),
  folder = path.join(root, "work", "compatibility-" + Date.now()),
  dataDir = path.join(folder, "data");
require("./helpers/cleanup.cjs").removeOnPass(folder);
fs.mkdirSync(folder, { recursive: true });
(async () => {
  const fixture = path.join(folder, "legacy-fixture.cjs");
  await build({
    stdin: {
      contents: `import {openTasks} from './tests/helpers/openTasks';export function create(directory){const store=openTasks(directory);let s=store.apply('board.create',{title:'Existing board'});s=store.apply('card.create',{listId:s.lists[0].id,title:'Existing task'});const card=s.cards[0];store.close();return card.id;}`,
      resolveDir: root,
      loader: "ts",
    },
    outfile: fixture,
    platform: "node",
    format: "cjs",
    bundle: true,
  });
  const cardId = require(fixture).create(dataDir),
    zip = new yazl.ZipFile(),
    backup = path.join(folder, "version-1.room.zip");
  zip.addFile(path.join(dataDir, "workspace.sqlite"), "workspace.sqlite");
  zip.addBuffer(
    Buffer.from(
      JSON.stringify({
        application: "MyWorkspace",
        format: 1,
        version: "0.1.1",
      }),
    ),
    "manifest.json",
  );
  const written = pipeline(zip.outputStream, fs.createWriteStream(backup));
  zip.end();
  await written;
  let app;
  try {
    app = await _electron.launch({
      executablePath: require("electron"),
      args: [root],
      cwd: root,
      env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
    });
    const page = await app.firstWindow();
    await page.waitForSelector(".welcome-start");
    assert.equal(
      (await page.evaluate(() => window.workspace.load())).cards[0].id,
      cardId,
    );
    const copies = fs
      .readdirSync(path.join(dataDir, "backups"))
      .filter((n) => n.startsWith("before-constellations-"));
    assert.equal(copies.length, 1);
    const { DatabaseSync } = require("node:sqlite");
    const saved = new DatabaseSync(path.join(dataDir, "backups", copies[0]), {
      readOnly: true,
    });
    assert.equal(saved.prepare("PRAGMA user_version").get().user_version, 1);
    saved.close();
    await page.evaluate(async () => {
      await window.worlds.execute({
        type: "space.create",
        title: "Current ideas",
      });
      await window.workspace.mutate("board.create", {
        title: "After legacy backup",
      });
    });
    await app.evaluate(({ dialog }, backup) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [backup],
      });
      dialog.showMessageBox = async () => ({ response: 1 });
    }, backup);
    assert.equal(await page.evaluate(() => window.shell.restore()), true);
    const tasks = await page.evaluate(() => window.workspace.load()),
      ideas = await page.evaluate(() => window.worlds.load());
    assert.equal(tasks.cards[0].id, cardId);
    assert.equal(tasks.boards.length, 1);
    assert.equal(ideas.spaces.length, 0);
    assert(
      fs
        .readdirSync(path.join(dataDir, "backups"))
        .some(
          (n) => n.startsWith("before-restore-") && n.endsWith(".room.zip"),
        ),
    );
    console.log(
      "COMPATIBILITY PASSED: existing Tasks preserved, pre-migration SQLite backup, format-1 restore migrates to current schema and saves previous ideas.",
    );
  } finally {
    if (app) await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
