// Notes demonstration screenshot: seeds a few labelled, colored and pinned
// notes (one with an image cover) and captures the grid to
// work/screens/<name>/notes.png. Usage: npm run build && node scripts/notes-demo.cjs <name>
// Uses an isolated data directory under work/; never opens user data.
const { _electron: electron } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");
const root = path.resolve(__dirname, "..");
const name = process.argv[2] || "notes-demo";
const out = path.join(root, "work", "screens", name);
const dataDir = path.join(root, "work", "notes-demo-data-" + Date.now());
require("./helpers/cleanup.cjs").removeOnPass(dataDir);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(dataDir, { recursive: true });
const image = path.join(dataDir, "cover.png");
fs.writeFileSync(image, require("./fixture.cjs").png());
const doc = (...lines) =>
  JSON.stringify({
    type: "doc",
    content: lines.map((text) => ({
      type: "paragraph",
      content: [{ type: "text", text }],
    })),
  });
const notes = [
  {
    title: "Идеи для босса",
    text: [
      "Три фазы: щит, призыв, ярость.",
      "Каждая фаза меняет музыку и арену.",
    ],
    color: "violet",
    labels: ["Игра"],
    pin: true,
    cover: true,
  },
  {
    title: "Список покупок",
    text: ["Молоко, хлеб, кофе, яблоки"],
    color: "sage",
    labels: [],
    pin: true,
  },
  {
    title: "Поездка в Рим",
    text: ["Билеты до 15-го, отель у Трастевере, музеи Ватикана утром."],
    color: "amber",
    labels: ["Путешествия"],
  },
  {
    title: "",
    text: ["Попробовать управление одной рукой на телефоне"],
    color: "default",
    labels: ["Идеи"],
  },
  {
    title: "Книги на зиму",
    text: ["Дюна", "Задача трёх тел", "Гиперион"],
    color: "blue",
    labels: [],
  },
  {
    title: "Ретро недели",
    text: ["Что получилось: прототип боя.", "Что улучшить: меньше встреч."],
    color: "rose",
    labels: ["Игра"],
  },
];
(async () => {
  let app;
  try {
    app = await electron.launch({
      executablePath: require("electron"),
      args: [root],
      cwd: root,
      env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
    });
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1400, height: 860 });
    await page.getByRole("button", { name: "Начать", exact: true }).click();
    // Seed through the bridge before Notes loads its snapshot.
    await app.evaluate(({ dialog }, image) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [image],
      });
    }, image);
    await page.evaluate(
      async (notes) => {
        const api = window.notes;
        for (const name of ["Игра", "Путешествия", "Идеи"])
          await api.execute({ type: "label.create", name });
        const labels = (await api.load()).labels;
        const colors = { Игра: "violet", Путешествия: "amber", Идеи: "blue" };
        for (const l of labels)
          await api.execute({
            type: "label.update",
            id: l.id,
            color: colors[l.name],
          });
        for (const n of [...notes].reverse()) {
          const id = crypto.randomUUID();
          await api.execute({
            type: "note.create",
            id,
            title: n.title,
            document: n.doc,
            labelIds: labels
              .filter((l) => n.labels.includes(l.name))
              .map((l) => l.id),
          });
          if (n.color !== "default")
            await api.execute({ type: "note.update", id, color: n.color });
          if (n.pin) await api.execute({ type: "note.pin", id, pinned: true });
          if (n.cover) await api.addFiles(id);
        }
      },
      notes.map((n) => ({ ...n, doc: doc(...n.text) })),
    );
    await page.getByRole("button", { name: "Заметки", exact: true }).click();
    await page
      .getByRole("button", { name: "Открыть заметку Идеи для босса" })
      .waitFor();
    await page.waitForFunction(
      () => document.querySelector(".note-card-cover img")?.naturalWidth > 0,
    );
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(out, "notes.png") });
    console.log("Notes screen saved to", out);
  } finally {
    if (app) await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
