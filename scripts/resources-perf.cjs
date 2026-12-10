// Resources at scale: a synthetic library of N items (default 1000; pass a
// number, e.g. `node scripts/resources-perf.cjs 5000`) with GIF previews,
// posters, variants and shared files, laid out under isolated data in work/.
// Measures how long the section takes to show, the size of the snapshot the
// window receives, the main thread's long tasks while scrolling, the memory
// of every process after scrolling, hovering hundreds of tiles, opening
// cards, "always" play and leaving and coming back several times, and how
// fast search answers. Fails when memory keeps growing from one round trip
// to the next or the page reports errors. Needs ffmpeg on PATH (it draws the
// previews once; items link to them, so 5000 items take little disk).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { createSession } = require("./helpers/app.cjs");

const N = Number(process.argv[2]) || 1000;
// Pictures of the grid and an open card, for a look by eye.
const screens = path.join(__dirname, "..", "work", "screens", "resources-perf");
const PER_PACK = 40;
const MEDIA = 12; // distinct previews; items link to them
const s = createSession("resources-perf");
const library = path.join(s.dataDir, "library", "VFX");
const media = path.join(s.dataDir, "media");

function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}
/** A hard link keeps one copy on disk; another volume gets a copy. */
function place(source, target) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  try {
    fs.linkSync(source, target);
  } catch {
    fs.copyFileSync(source, target);
  }
}

/** Animated previews close to the lab's: 512×384, 25 fps, 3 s, ~300 KB each. */
function drawMedia() {
  fs.mkdirSync(media, { recursive: true });
  for (let i = 0; i < MEDIA; i++) {
    const gif = path.join(media, `p${i}.gif`);
    const png = path.join(media, `p${i}.png`);
    const motion = `x='180+120*sin(t*${2 + (i % 4)})':y='130+90*cos(t*${3 + (i % 3)})'`;
    execFileSync("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-t",
      "3",
      "-f",
      "lavfi",
      "-i",
      "color=c=0x121419:s=512x384:r=25,format=rgb24",
      "-t",
      "3",
      "-f",
      "lavfi",
      "-i",
      `testsrc2=s=150x110:r=25`,
      "-filter_complex",
      `[0][1]overlay=${motion},hue=h=${i * 30},split[a][b];[a]palettegen[p];[b][p]paletteuse`,
      "-loop",
      "0",
      gif,
    ]);
    execFileSync("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      gif,
      "-frames:v",
      "1",
      "-update",
      "1",
      png,
    ]);
  }
}

/** The catalog: packs of 40, every third item with two variants, 8 shared files each. */
function layOut() {
  write(path.join(library, "catalog.json"), JSON.stringify({ title: "VFX" }));
  write(path.join(library, "instruction.md"), "# VFX\n");
  const shared = [];
  for (let i = 0; i < 200; i++) {
    const rel = `Pack/Textures/shared${i}.png`;
    write(path.join(library, "_Shared", rel), "png");
    write(
      path.join(library, "_Shared", rel + ".meta"),
      `guid: ${String(i).padStart(32, "0")}\n`,
    );
    shared.push(rel);
  }
  const words = [
    "огонь",
    "взрыв",
    "искры",
    "дым",
    "магия",
    "удар",
    "лёд",
    "вода",
  ];
  for (let i = 0; i < N; i++) {
    const pack = `Pack ${String(Math.floor(i / PER_PACK) + 1).padStart(3, "0")}`;
    const name = `Effect ${String(i).padStart(5, "0")}`;
    const dir = path.join(library, pack, name);
    const m = i % MEDIA;
    place(path.join(media, `p${m}.gif`), path.join(dir, "preview.gif"));
    place(path.join(media, `p${m}.png`), path.join(dir, "poster.png"));
    const own = [
      `${name}.prefab`,
      "Materials/fx.mat",
      "Textures/fx.png",
      "Meshes/fx.fbx",
    ];
    for (const f of own) {
      write(path.join(dir, f), "asset");
      write(
        path.join(dir, f + ".meta"),
        `guid: ${(i * 10 + own.indexOf(f)).toString(16).padStart(32, "0")}\n`,
      );
    }
    const variants =
      i % 3 === 0
        ? ["Blue", "Red"].map((v, k) => {
            const n = (m + k + 1) % MEDIA;
            place(
              path.join(media, `p${n}.gif`),
              path.join(dir, `variants/0${k + 1} ${v}.gif`),
            );
            place(
              path.join(media, `p${n}.png`),
              path.join(dir, `variants/0${k + 1} ${v}.png`),
            );
            return {
              name: v,
              prefab: own[0],
              preview: `variants/0${k + 1} ${v}.gif`,
              poster: `variants/0${k + 1} ${v}.png`,
            };
          })
        : undefined;
    write(
      path.join(dir, "manifest.json"),
      JSON.stringify({
        format: 1,
        name,
        pack,
        prefab: own[0],
        pipeline: "Built-in + URP",
        duration: 1 + (i % 4),
        loop: i % 2 === 0,
        tags: [words[i % words.length], words[(i + 3) % words.length]],
        note: "Частицы сталкиваются с миром: в сцене нужна земля с коллайдером.",
        preview: "preview.gif",
        poster: "poster.png",
        ...(variants ? { variants } : {}),
        files: [
          ...own.map((f) => ({ path: f, kind: "other", size: 5 })),
          ...shared
            .slice(i % 190, (i % 190) + 8)
            .map((f) => ({ path: f, shared: true, size: 3 })),
        ],
        lab: { version: 1 },
      }),
    );
  }
}

const rows = [];
async function measure(label, extra = {}) {
  const m = await s.memory();
  rows.push({ label, ...m, ...extra });
  console.log(
    label.padEnd(26),
    String(m.total).padStart(6),
    "MB",
    JSON.stringify(m.byType),
    Object.keys(extra).length ? JSON.stringify(extra) : "",
  );
  return m;
}

s.run(`RESOURCES PERF (${N} items)`, async () => {
  let t = Date.now();
  drawMedia();
  layOut();
  console.log(`library laid out in ${Date.now() - t} ms`);

  await s.launch();
  const { page } = s;
  const grid = page.locator(".resources-scroll");
  const tiles = page.locator(".resource-tile");
  await page.waitForTimeout(2000);
  await measure("idle (Tasks)");

  t = Date.now();
  await page.getByRole("button", { name: "Ресурсы", exact: true }).click();
  await tiles.first().waitFor({ timeout: 120000 });
  const firstTile = Date.now() - t;
  const domTiles = await tiles.count();
  await page.waitForTimeout(1500);
  const bytes = await page.evaluate(
    async () => JSON.stringify(await window.resources.load()).length,
  );
  const loadMs = await page.evaluate(async () => {
    const a = performance.now();
    await window.resources.load();
    return Math.round(performance.now() - a);
  });
  const refreshMs = await page.evaluate(async () => {
    const a = performance.now();
    await window.resources.refresh();
    return Math.round(performance.now() - a);
  });
  fs.mkdirSync(screens, { recursive: true });
  await page.screenshot({ path: path.join(screens, "grid.png") });
  await measure("section open", {
    firstTileMs: firstTile,
    domTiles,
    snapshotKB: Math.round(bytes / 1024),
    loadMs,
    refreshMs,
  });

  // Long tasks of the page's main thread while the grid scrolls to the end.
  await page.evaluate(() => {
    window.__long = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__long += e.duration;
    }).observe({ type: "longtask", buffered: false });
  });
  t = Date.now();
  for (;;) {
    const done = await grid.evaluate((el) => {
      el.scrollBy(0, el.clientHeight * 0.9);
      return el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
    });
    await page.waitForTimeout(60);
    if (done) break;
  }
  const scrollLong = Math.round(await page.evaluate(() => window.__long));
  await page.waitForTimeout(1500);
  await measure("scrolled to the end", {
    scrollMs: Date.now() - t,
    longTaskMs: scrollLong,
  });

  /** Scrolls to a share of the grid (0..1) and waits for its tiles. */
  const goTo = async (share) => {
    await grid.evaluate(
      (el, f) => el.scrollTo(0, (el.scrollHeight - el.clientHeight) * f),
      share,
    );
    await page.waitForTimeout(80);
  };
  // Hover 150 tiles spread over the grid (5 per stop): each GIF plays.
  for (let k = 0; k < 30; k++) {
    await goTo(k / 29);
    for (let j = 0; j < 5; j++) {
      const tile = tiles.nth(j * 2);
      await tile.hover();
      await page.waitForTimeout(120);
    }
  }
  await page.mouse.move(2, 2);
  await page.waitForTimeout(1500);
  await measure("150 previews played");

  // Open and close 30 cards.
  t = Date.now();
  for (let k = 0; k < 30; k++) {
    await goTo(k / 29);
    const tile = tiles.nth(3);
    await tile.click();
    await page.locator(".resource-detail h2").waitFor();
    if (k === 10) {
      await page
        .locator(".resource-files li", { hasText: ".prefab" })
        .waitFor();
      await page.screenshot({ path: path.join(screens, "card.png") });
    }
    await page.keyboard.press("Escape");
    await page.locator(".resource-detail").waitFor({ state: "detached" });
  }
  await measure("30 cards opened", {
    perCardMs: Math.round((Date.now() - t) / 30),
  });

  // Search: time from typing to the filtered grid.
  const search = page.getByRole("textbox", { name: "Поиск ресурсов" });
  t = Date.now();
  await search.fill("Effect 00042");
  await page.waitForFunction(
    () => document.querySelectorAll(".resource-tile").length === 1,
  );
  const searchMs = Date.now() - t;
  t = Date.now();
  await search.fill("");
  await page.waitForFunction(
    () => document.querySelectorAll(".resource-tile").length > 1,
  );
  await measure("search", { narrowMs: searchMs, clearMs: Date.now() - t });

  // "Always" play while scrolling.
  await page.getByRole("button", { name: "Всегда", exact: true }).click();
  await grid.evaluate((el) => el.scrollTo(0, 0));
  for (let k = 0; k < 25; k++) {
    await grid.evaluate((el) => el.scrollBy(0, el.clientHeight * 0.9));
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(1500);
  await measure("always-play scroll");
  await page
    .getByRole("button", { name: "При наведении", exact: true })
    .click();

  // Leave and come back: memory must not climb round after round.
  const rounds = [];
  for (let r = 1; r <= 5; r++) {
    await page.getByRole("button", { name: "Задачи", exact: true }).click();
    await page.waitForTimeout(2500);
    await measure(`round ${r}: in Tasks`);
    t = Date.now();
    await page.getByRole("button", { name: "Ресурсы", exact: true }).click();
    await tiles.first().waitFor();
    const back = Date.now() - t;
    await grid.evaluate((el) => el.scrollTo(0, el.scrollHeight / 2));
    await page.waitForTimeout(1500);
    rounds.push((await measure(`round ${r}`, { reopenMs: back })).total);
  }

  const growth = rounds[4] - rounds[1];
  console.log(`growth from round 2 to round 5: ${growth} MB`);
  assert.ok(
    growth < 120,
    `memory keeps growing when the section is reopened (+${growth} MB)`,
  );
});
