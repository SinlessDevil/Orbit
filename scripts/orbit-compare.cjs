// Orbit design check: captures Welcome and a Tasks board seeded like the
// reference (docs/design/orbit/03-tasks.png) at the reference window size,
// then writes side-by-side "reference | app" images to work/screens/<name>.
// Usage: npm run build && node scripts/orbit-compare.cjs <name>
// Uses an isolated data directory under work/; never opens user data.
// Comparison images are made with Python + Pillow (scripts/orbit-compare.py).
const { _electron: electron } = require("playwright");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
const root = path.resolve(__dirname, "..");
const name = process.argv[2] || "orbit-compare";
const out = path.join(root, "work", "screens", name);
const dataDir = path.join(root, "work", "orbit-compare-data-" + Date.now());
fs.mkdirSync(out, { recursive: true });

// The reference window is ~1584x890 px including its title bar.
const VIEWPORT = { width: 1584, height: 890 };

(async () => {
  let app;
  try {
    app = await electron.launch({
      executablePath: require("electron"),
      args: [root],
      cwd: root,
      env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
      timeout: 30000,
    });
    const page = await app.firstWindow({ timeout: 30000 });
    await page.setViewportSize(VIEWPORT);
    const mutate = (op, payload) =>
      page.evaluate(([o, p]) => window.workspace.mutate(o, p), [op, payload]);
    const shot = async (file) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1200); // entrance animations settle
      await page.screenshot({ path: path.join(out, file + ".png") });
    };

    await page.waitForSelector(".welcome-start", { timeout: 20000 });
    // Reference texts are English.
    await mutate("settings.update", { language: "en" });
    await page.reload();
    await page.waitForSelector(".welcome-start");
    await shot("app-welcome");

    // Board shaped like the reference: three lists, five cards, labels, dates.
    let s = await mutate("board.create", { title: "Puzzle" });
    const board = s.boards.at(-1);
    const lists = s.lists.filter((l) => l.boardId === board.id);
    const [todo, progress, done] = lists;
    await mutate("list.update", { id: todo.id, title: "In progress" });
    await mutate("list.update", { id: progress.id, title: "Done" });
    await mutate("list.update", { id: done.id, title: "To do" });
    const label = async (title, color) =>
      (await mutate("label.create", { boardId: board.id, title, color })).labels
        .filter((l) => l.title === title)
        .at(-1).id;
    const labels = {
      Design: await label("Design", "sage"),
      Dev: await label("Dev", "blue"),
      Setup: await label("Setup", "gray"),
      Planning: await label("Planning", "violet"),
      Assets: await label("Assets", "sage"),
    };
    // Small round "photo" thumbnails like the reference, drawn in the renderer.
    let hue = 260;
    const makeImage = async () => {
      hue = (hue + 83) % 360;
      const dataUrl = await page.evaluate((h) => {
        const c = document.createElement("canvas");
        c.width = c.height = 120;
        const g = c.getContext("2d");
        const grad = g.createLinearGradient(0, 0, 0, 120);
        grad.addColorStop(0, `hsl(${h},55%,62%)`);
        grad.addColorStop(1, `hsl(${(h + 50) % 360},45%,18%)`);
        g.fillStyle = grad;
        g.fillRect(0, 0, 120, 120);
        g.fillStyle = `hsla(${(h + 180) % 360},60%,70%,0.6)`;
        g.beginPath();
        g.arc(70, 50, 22, 0, Math.PI * 2);
        g.fill();
        return c.toDataURL("image/png");
      }, hue);
      const file = path.join(dataDir, `thumb-${hue}.png`);
      fs.writeFileSync(file, Buffer.from(dataUrl.split(",")[1], "base64"));
      return file;
    };
    const description = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Notes" }] },
      ],
    };
    const card = async (listId, title, tag, due, isDone) => {
      s = await mutate("card.create", { listId, title });
      const id = s.cards.filter((c) => c.title === title).at(-1).id;
      await mutate("card.update", {
        id,
        due,
        done: isDone,
        description: JSON.stringify(description),
      });
      await mutate("card.label", {
        cardId: id,
        labelId: labels[tag],
        enabled: true,
      });
      const file = await makeImage();
      await app.evaluate(({ dialog }, f) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [f],
        });
      }, file);
      await page.evaluate((cardId) => window.workspace.addFiles(cardId), id);
    };
    await card(
      todo.id,
      "Design puzzle mechanics",
      "Design",
      "2027-01-28",
      true,
    );
    await card(
      todo.id,
      "Implement level generator",
      "Dev",
      "2027-02-02",
      false,
    );
    await card(progress.id, "Project setup", "Setup", "2027-01-20", true);
    await card(
      progress.id,
      "Define requirements",
      "Planning",
      "2027-01-22",
      true,
    );
    await card(done.id, "Create level assets", "Assets", "2027-02-05", false);
    await mutate("settings.update", {
      showWelcome: false,
      lastBoardId: board.id,
    });
    await page.reload();
    await page.locator(".board-column").first().waitFor();
    await shot("app-tasks");
  } finally {
    if (app) await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
  execFileSync(
    "python",
    ["-I", path.join(__dirname, "orbit-compare.py"), out],
    {
      stdio: "inherit",
    },
  );
  console.log("Comparison saved to", out);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
