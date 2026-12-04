// Regression: the sky stays populated at maximum zoom and follows long pans.
// Uses an isolated database and actual rendered canvas pixels, never user data.
const { _electron: electron } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const dataDir = path.join(root, "work", "sky-test-" + Date.now());
require("./helpers/cleanup.cjs").removeOnPass(dataDir);
const out = path.join(root, "work", "screens", process.argv[2] || "sky-test");
fs.mkdirSync(out, { recursive: true });

(async () => {
  let app;
  try {
    app = await electron.launch({
      executablePath: process.env.ROOM_TEST_EXE || require("electron"),
      args: process.env.ROOM_TEST_EXE ? [] : [root],
      cwd: root,
      env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
    });
    const page = await app.firstWindow();
    await page.getByRole("button", { name: "Начать", exact: true }).waitFor();
    const id = await page.evaluate(async () => {
      const s = await window.worlds.execute({
        type: "space.create",
        title: "Проверка звёздного фона",
      });
      return s.spaces[0].id;
    });
    async function capture(name, position, target) {
      await page.evaluate(
        ({ id, position, target }) =>
          window.worlds.execute({
            type: "space.view",
            id,
            camera: { position, target },
          }),
        { id, position, target },
      );
      await page.reload();
      await page.getByRole("button", { name: "Начать", exact: true }).click();
      await page.getByRole("button", { name: "Миры", exact: true }).click();
      const canvas = page.locator('[data-testid="space-3d"] canvas');
      await canvas.waitFor();
      // The nebula shader compiles in the background; sample after it is baked.
      await page
        .locator('[data-testid="space-3d"] canvas[data-sky="ready"]')
        .waitFor({ timeout: 30000 });
      await page.waitForTimeout(800);
      const png = await canvas.screenshot({
        path: path.join(out, name + ".png"),
        // Overlaid labels/buttons must not count as bright star pixels.
        style:
          ".world-label-layer, .world-camera-controls, .world-navigation-hint { visibility: hidden !important; }",
      });
      return png.toString("base64");
    }
    const far = await capture("max-zoom", [0, 0, 1500], [0, 0, 0]);
    const panned = await capture(
      "max-zoom-panned",
      [3000, -2000, 2000],
      [3000, -2000, 500],
    );
    const reverse = await capture("max-zoom-reverse", [0, 0, -1500], [0, 0, 0]);
    const pixels = await app.evaluate(
      ({ nativeImage }, images) => {
        const [a, b, c] = images.map((png) =>
          nativeImage.createFromBuffer(Buffer.from(png, "base64")),
        );
        const { width, height } = a.getSize();
        const buffers = [a, b, c].map((i) => i.toBitmap());
        const stars = [Array(4).fill(0), Array(4).fill(0)];
        let changed = 0,
          sampled = 0;
        for (let y = 0; y < height; y++)
          for (let x = 0; x < width; x++) {
            // Exclude world-space ideas/cluster glows in the middle of the screen.
            if (
              x > width * 0.3 &&
              x < width * 0.7 &&
              y > height * 0.3 &&
              y < height * 0.7
            )
              continue;
            const offset = (y * width + x) * 4;
            const quadrant =
              Number(x >= width / 2) + Number(y >= height / 2) * 2;
            for (const [index, buffer] of [
              [0, buffers[0]],
              [1, buffers[2]],
            ])
              if (
                Math.max(
                  buffer[offset],
                  buffer[offset + 1],
                  buffer[offset + 2],
                ) > 90
              )
                stars[index][quadrant]++;
            if (
              [0, 1, 2].some(
                (n) =>
                  Math.abs(buffers[0][offset + n] - buffers[1][offset + n]) >
                  10,
              )
            )
              changed++;
            sampled++;
          }
        return { stars, changedFraction: changed / sampled };
      },
      [far, panned, reverse],
    );
    console.log("Sky pixel checks:", pixels);
    assert(
      pixels.stars.every((view) => view.every((count) => count > 15)),
      "stars must fill all quadrants at maximum zoom in both directions",
    );
    assert(
      pixels.changedFraction < 0.01,
      "panning must preserve the distant sky at the same orientation",
    );
    console.log("SPACE BACKGROUND TEST PASSED. Screens:", out);
  } finally {
    if (app) await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
