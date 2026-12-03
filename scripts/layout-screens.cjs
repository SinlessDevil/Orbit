// Screenshots of the four sections at several window and sidebar widths, on
// demo data, for comparing the adaptive layout before and after a change:
// node scripts/layout-screens.cjs <name> → work/screens/<name>/layout-*.png.
// Isolated data under work/; Design needs npm run build:design-editor.
const fs = require("node:fs");
const path = require("node:path");
const { createSession, root } = require("./helpers/app.cjs");

const name = process.argv[2] || "layout";
const out = path.join(root, "work", "screens", name);
fs.mkdirSync(out, { recursive: true });
const s = createSession("layout-screens");
const SIZES = [
  [900, 650],
  [1100, 760],
  [1440, 940],
];
const SIDEBARS = [272, 200, 420];

/** A board with cards, notes, a world with stars and a design. */
async function seed(page) {
  await page.evaluate(async () => {
    let st = await window.workspace.mutate("board.create", {
      title: "Игровой прототип",
    });
    for (const list of st.lists.slice(0, 3))
      for (const title of ["Меню и настройки", "Экран загрузки", "Звук"])
        st = await window.workspace.mutate("card.create", {
          listId: list.id,
          title,
        });
    await window.workspace.mutate("settings.update", { showWelcome: false });
    for (const title of ["План недели", "Идеи для уровня", "Покупки"])
      window.notes.execute({
        type: "note.create",
        id: crypto.randomUUID(),
        title,
      });
    const world = await window.worlds.execute({
      type: "space.create",
      title: "Космическая игра",
    });
    const space = world.spaces[0];
    for (const title of ["Механики", "История", "Персонажи"])
      await window.worlds.execute({
        type: "node.create",
        spaceId: space.id,
        parentId: space.rootId,
        title,
      });
    await window.design.create(crypto.randomUUID(), "Экран входа");
  });
}

s.run("LAYOUT SCREENS", async () => {
  await s.launch();
  await seed(s.page);
  for (const sidebar of SIDEBARS) {
    await s.page.evaluate(
      (sidebarWidth) =>
        window.workspace.mutate("settings.update", { sidebarWidth }),
      sidebar,
    );
    await s.page.reload();
    await s.page.locator(".sidebar").waitFor();
    for (const [width, height] of SIZES) {
      if (sidebar !== 272 && width !== 900) continue;
      await s.page.setViewportSize({ width, height });
      for (const section of ["tasks", "notes", "worlds", "design"]) {
        await s.open(section);
        await s.page.waitForTimeout(section === "worlds" ? 1500 : 500);
        await s.page.screenshot({
          path: path.join(out, `layout-${width}-s${sidebar}-${section}.png`),
        });
      }
    }
  }
  console.log("Screens in", out);
});
