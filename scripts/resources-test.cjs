// Resources: a catalog laid out under data/library shows in the section;
// previews load through room://library (protocol and CSP), a GIF plays under
// the pointer, the item's card writes tags and the note into its manifest,
// the instruction is edited, shared files list their uses, a new catalog
// makes its folder and the agent request reaches the clipboard. Isolated data
// under work/.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSession } = require("./helpers/app.cjs");

// 1×1 pictures: a PNG poster and a GIF preview.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const GIF = Buffer.from(
  "R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==",
  "base64",
);

const s = createSession("resources-test");
const fx = path.join(s.dataDir, "library", "FX");
const itemDir = path.join(fx, "Fireballs", "Fireball 03");
const manifestFile = path.join(itemDir, "manifest.json");
function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}
write(path.join(fx, "catalog.json"), JSON.stringify({ title: "FX" }));
write(
  path.join(fx, "instruction.md"),
  "# Как переносить\n\nКопируйте с .meta.",
);
write(path.join(fx, "_Shared", "Textures", "Spark.png"), PNG);
write(
  manifestFile,
  JSON.stringify({
    format: 1,
    name: "Fireball 03",
    pack: "Fireball Prefabs",
    pipeline: "URP",
    duration: 2,
    loop: true,
    movesByScript: true,
    tags: ["огонь"],
    preview: "preview.gif",
    poster: "poster.png",
    variants: [{ name: "Mobile" }],
    files: [
      { path: "Fireball 03.prefab" },
      { path: "Textures/Spark.png", shared: true },
    ],
    labField: 7,
  }),
);
write(path.join(itemDir, "preview.gif"), GIF);
write(path.join(itemDir, "poster.png"), PNG);
write(path.join(itemDir, "Fireball 03.prefab"), "prefab");
const manifest = () => JSON.parse(fs.readFileSync(manifestFile, "utf8"));

s.run("RESOURCES (library section)", async () => {
  await s.launch();
  const { page } = s;
  await page.getByRole("button", { name: "Ресурсы", exact: true }).click();
  await page.getByRole("heading", { name: "FX", exact: true }).waitFor();
  const tile = page.locator(".resource-tile", { hasText: "Fireball 03" });
  await tile.waitFor();
  const loaded = (locator) =>
    locator.evaluate((img) => img.complete && img.naturalWidth > 0);
  const tileImage = tile.locator(".resource-thumb img");
  await page.waitForFunction(
    (el) => el.complete && el.naturalWidth > 0,
    await tileImage.elementHandle(),
  );
  assert.match(await tileImage.getAttribute("src"), /poster\.png$/);
  console.log("PASS: the catalog and a poster load through room://library");

  await tile.hover();
  await page.waitForFunction(() =>
    /preview\.gif$/.test(
      document.querySelector(".resource-tile .resource-thumb img")?.src ?? "",
    ),
  );
  assert(await loaded(tile.locator(".resource-thumb img")));
  console.log("PASS: the GIF preview plays under the pointer");

  await tile.click();
  const detail = page.locator(".resource-detail");
  await detail.getByRole("heading", { name: "Fireball 03" }).waitFor();
  await detail.getByText("Двигается скриптом", { exact: false }).waitFor();
  await detail.getByRole("button", { name: "Mobile" }).waitFor();
  await detail.getByText("Textures/Spark.png").waitFor();
  const tagInput = detail.getByRole("textbox", { name: "Новый тег" });
  await tagInput.fill("снаряд");
  await tagInput.press("Enter");
  await detail.locator(".resource-tag", { hasText: "снаряд" }).waitFor();
  assert.deepEqual(manifest().tags, ["огонь", "снаряд"]);
  await detail.getByRole("button", { name: "Убрать тег огонь" }).click();
  await page.waitForFunction(
    () =>
      !document.querySelector(".resource-tag")?.textContent?.includes("огонь"),
  );
  assert.deepEqual(manifest().tags, ["снаряд"]);
  const note = detail.locator("textarea.resource-note");
  await note.fill("для босса");
  await detail.getByRole("heading", { name: "Fireball 03" }).click();
  for (let i = 0; i < 50 && manifest().note !== "для босса"; i++)
    await page.waitForTimeout(100);
  assert.equal(manifest().note, "для босса");
  assert.equal(manifest().labField, 7, "the lab's own field stays");
  console.log("PASS: tags and the note are written into manifest.json");

  const clipboardBefore = await s.app.evaluate(({ clipboard }) =>
    clipboard.readText(),
  );
  try {
    await detail
      .getByRole("button", { name: "Скопировать запрос агенту" })
      .click();
    await page.getByText("Запрос для агента скопирован").waitFor();
    const copied = await s.app.evaluate(({ clipboard }) =>
      clipboard.readText(),
    );
    assert.match(copied, /«Fireball 03» из каталога «FX»/);
  } finally {
    await s.app.evaluate(
      ({ clipboard }, text) => clipboard.writeText(text),
      clipboardBefore,
    );
  }
  console.log("PASS: the request for the agent is copied");
  await detail.getByRole("button", { name: "Закрыть" }).click();
  await detail.waitFor({ state: "detached" });

  await page.getByRole("tab", { name: /Общие файлы/ }).click();
  const row = page.locator(".resource-table tr", {
    hasText: "Textures/Spark.png",
  });
  assert.equal((await row.locator("td").nth(1).textContent()).trim(), "1");
  await page.getByRole("tab", { name: "Инструкция" }).click();
  await page.getByRole("heading", { name: "Как переносить" }).waitFor();
  await page.getByRole("button", { name: "Изменить" }).click();
  await page
    .getByRole("textbox", { name: "Инструкция каталога (Markdown)" })
    .fill("# Новая инструкция");
  await page.getByRole("button", { name: "Сохранить" }).click();
  await page.getByRole("heading", { name: "Новая инструкция" }).waitFor();
  assert.equal(
    fs.readFileSync(path.join(fx, "instruction.md"), "utf8"),
    "# Новая инструкция",
  );
  console.log("PASS: shared files and the instruction");

  // A video preview: the page records a short WebM, the lab's folder gets it,
  // the section reloads (as after an agent's change) and the card's player
  // plays and seeks it (byte ranges of room://library).
  const webm = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement("canvas"), {
      width: 64,
      height: 64,
    });
    const ctx = canvas.getContext("2d");
    const recorder = new MediaRecorder(canvas.captureStream(30), {
      mimeType: "video/webm",
    });
    const chunks = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const done = new Promise((resolve) => (recorder.onstop = resolve));
    recorder.start();
    const start = performance.now();
    await new Promise((resolve) => {
      const draw = () => {
        const t = performance.now() - start;
        ctx.fillStyle = `hsl(${t / 4}, 80%, 50%)`;
        ctx.fillRect(0, 0, 64, 64);
        if (t < 1200) requestAnimationFrame(draw);
        else resolve();
      };
      draw();
    });
    recorder.stop();
    await done;
    const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
    let binary = "";
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary);
  });
  const videoDir = path.join(fx, "Smoke", "Low Mist");
  write(path.join(videoDir, "preview.webm"), Buffer.from(webm, "base64"));
  write(
    path.join(videoDir, "manifest.json"),
    JSON.stringify({
      name: "Low Mist",
      pack: "Smoke",
      loop: true,
      preview: "preview.webm",
    }),
  );
  await s.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].webContents.send(
      "shell:data-changed",
      "resources",
    ),
  );
  await page.getByRole("tab", { name: /Ресурсы/ }).click();
  await page.locator(".resource-tile", { hasText: "Low Mist" }).click();
  const player = page.locator(".resource-detail video");
  await page.waitForFunction(
    (v) => v.readyState >= 2 && !v.paused,
    await player.elementHandle(),
  );
  const seeked = await player.evaluate(
    (v) =>
      new Promise((resolve) => {
        v.pause();
        v.addEventListener("seeked", () => resolve(v.currentTime), {
          once: true,
        });
        v.currentTime = 0.5;
      }),
  );
  assert(Math.abs(seeked - 0.5) < 0.2, "seeked to " + seeked);
  console.log("PASS: a WebM preview plays and seeks");
  await page
    .locator(".resource-detail")
    .getByRole("button", { name: "Закрыть" })
    .click();

  // A new resource made by hand: fields, a folder of files with .meta, a
  // GIF preview and a poster, each chosen in main's file dialog.
  const source = path.join(s.dataDir, "my-effect");
  write(path.join(source, "Glow Ring.prefab"), "prefab");
  write(
    path.join(source, "Glow Ring.prefab.meta"),
    "guid: " + "d".repeat(32) + "\n",
  );
  write(path.join(source, "Textures", "Ring.png"), PNG);
  write(path.join(s.dataDir, "ring.gif"), GIF);
  write(path.join(s.dataDir, "ring.png"), PNG);
  await page.getByRole("button", { name: "Новый ресурс", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Новый ресурс" });
  await form.getByRole("textbox", { name: "Название" }).fill("Glow Ring");
  await form.getByRole("textbox", { name: "Пак" }).fill("My FX");
  await form
    .getByRole("textbox", { name: "Теги через запятую" })
    .fill("свет, кольцо");
  const pickers = form.getByRole("button", { name: "Выбрать…" });
  for (const file of [
    source,
    path.join(s.dataDir, "ring.gif"),
    path.join(s.dataDir, "ring.png"),
  ]) {
    await s.answerOpen(file);
    await pickers.first().click();
    await form.getByText(path.basename(file), { exact: true }).waitFor();
  }
  await form.getByRole("button", { name: "Добавить" }).click();
  await form.waitFor({ state: "detached" });
  const made = page.locator(".resource-detail");
  await made.getByRole("heading", { name: "Glow Ring" }).waitFor();
  await made.getByText("Textures/Ring.png").waitFor();
  const madeDir = path.join(fx, "My FX", "Glow Ring");
  const madeManifest = JSON.parse(
    fs.readFileSync(path.join(madeDir, "manifest.json"), "utf8"),
  );
  assert.deepEqual(madeManifest.tags, ["свет", "кольцо"]);
  assert.equal(madeManifest.preview, "preview.gif");
  assert.equal(
    madeManifest.files.find((f) => f.path === "Glow Ring.prefab").guid,
    "d".repeat(32),
  );
  assert(fs.existsSync(path.join(madeDir, "Glow Ring.prefab.meta")));
  console.log("PASS: a new resource is made from picked files");

  await made.getByRole("button", { name: "Изменить ресурс" }).click();
  const edit = page.getByRole("dialog", { name: "Изменить ресурс" });
  await edit.getByRole("textbox", { name: "Название" }).fill("Glow Ring Big");
  await edit.getByRole("button", { name: "Сохранить" }).click();
  await edit.waitFor({ state: "detached" });
  await made.getByRole("heading", { name: "Glow Ring Big" }).waitFor();
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(madeDir, "manifest.json"), "utf8"))
      .name,
    "Glow Ring Big",
  );
  console.log("PASS: a resource is edited");
  await made.getByRole("button", { name: "Закрыть" }).click();

  await page
    .getByRole("button", { name: "Новый каталог", exact: true })
    .click();
  await s.answerPrompt("Новый каталог", "Модели");
  // The catalog's title (its starter instruction has the same heading).
  await page.locator(".resource-head h1", { hasText: "Модели" }).waitFor();
  assert(fs.existsSync(path.join(s.dataDir, "library", "Модели", "_Shared")));
  console.log("PASS: a new catalog makes its folder");
});
