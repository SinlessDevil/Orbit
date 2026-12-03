// The demo profile shared by the suite test and the manual demo: every
// section with representative content and links between them, created
// through the public bridges (no SQL). Card: text with a [[link]] to a note,
// labels, a due date, completion, a checklist, an image; a template and an
// archived card. World: a root, branches, text, an image and an extra link.
// Notes: a checklist note linking a card, a star and a design, a label, a pin,
// a template and an archived note. Design: a .fig with local styles.
const fs = require("node:fs");
const path = require("node:path");
const { root } = require("./app.cjs");

const doc = (...content) => JSON.stringify({ type: "doc", content });
const paragraph = (...content) => ({ type: "paragraph", content });
const text = (value) => ({ type: "text", text: value });
const link = (kind, id, title) => ({
  type: "noteLink",
  attrs: { kind, id, title },
});

/** Seeds the profile through `s` (an app.cjs session on the welcome screen). */
async function seedDemo(s) {
  const image = path.join(s.dataDir, "demo-picture.png");
  fs.writeFileSync(image, require("../fixture.cjs").png());
  const page = s.page;

  // Ids first: links point at items made in other sections.
  const ids = await page.evaluate(async () => {
    const W = window.workspace;
    let st = await W.mutate("board.create", { title: "Космическая игра" });
    const board = st.boards[0],
      lists = st.lists.filter((l) => l.boardId === board.id);
    const card = async (listId, title) => {
      st = await W.mutate("card.create", { listId, title });
      return st.cards.find((c) => c.title === title).id;
    };
    const menu = await card(lists[0].id, "Главное меню");
    const hud = await card(lists[1].id, "Интерфейс боя");
    const done = await card(lists[2].id, "Прототип полёта");
    const old = await card(lists[0].id, "Старый экран");
    const template = await card(lists[0].id, "Шаблон: баг");
    st = await W.mutate("label.create", {
      boardId: board.id,
      title: "UI",
      color: "blue",
    });
    const label = st.labels[0].id;
    await W.mutate("card.label", {
      cardId: menu,
      labelId: label,
      enabled: true,
    });
    await W.mutate("card.update", { id: menu, due: "2026-12-20" });
    await W.mutate("card.update", { id: done, done: true });
    await W.mutate("card.update", { id: old, archived: true });
    await W.mutate("card.update", { id: template, isTemplate: true });
    st = await W.mutate("checklist.create", { cardId: menu, title: "Шаги" });
    const checklist = st.checklists.find((c) => c.cardId === menu).id;
    for (const title of ["Макет", "Вёрстка", "Звук"])
      await W.mutate("item.create", { checklistId: checklist, title });

    const N = window.worlds;
    let w = await N.execute({ type: "space.create", title: "Мир игры" });
    const space = w.spaces[0];
    const star = async (parentId, title) => {
      const before = new Set(w.nodes.map((n) => n.id));
      w = await N.execute({
        type: "node.create",
        spaceId: space.id,
        parentId,
        title,
      });
      return w.nodes.find((n) => !before.has(n.id)).id;
    };
    const mechanics = await star(space.rootId, "Механики");
    const story = await star(space.rootId, "История");
    await star(mechanics, "Полёт");
    await N.execute({
      type: "link.create",
      sourceId: story,
      targetId: mechanics,
    });

    const designId = crypto.randomUUID();
    await window.design.create(designId, "Экран входа");
    return { board: board.id, menu, hud, done, mechanics, story, designId };
  });

  // Texts with links, notes, files.
  const notes = await page.evaluate(
    async ({ ids, docs }) => {
      const run = (c) => window.notes.execute(c);
      const plan = crypto.randomUUID(),
        archived = crypto.randomUUID(),
        templateSource = crypto.randomUUID();
      await run({
        type: "note.create",
        id: plan,
        title: "План спринта",
        document: docs.plan,
      });
      await run({ type: "note.pin", id: plan, pinned: true });
      const labels = await run({
        type: "label.create",
        name: "Игра",
        color: "sage",
      });
      await run({
        type: "note.labels",
        id: plan,
        labelIds: [labels.labels[0].id],
      });
      await run({ type: "note.create", id: archived, title: "Старые идеи" });
      await run({ type: "note.archive", id: archived, archived: true });
      await run({ type: "note.create", id: templateSource, title: "Ретро" });
      await run({
        type: "note.saveAsTemplate",
        id: templateSource,
        templateId: crypto.randomUUID(),
      });
      await window.workspace.mutate("card.update", {
        id: ids.hud,
        description: docs.card.replace("NOTE_ID", plan),
      });
      await window.worlds.execute({
        type: "node.update",
        id: ids.mechanics,
        document: docs.star,
      });
      return { plan, archived };
    },
    {
      ids,
      docs: {
        plan: doc(
          paragraph(
            text("Задача "),
            link("card", ids.hud, "Интерфейс боя"),
            text(", звезда "),
            link("star", ids.mechanics, "Механики"),
            text(", макет "),
            link("design", ids.designId, "Экран входа"),
          ),
          {
            type: "taskList",
            content: [
              {
                type: "taskItem",
                attrs: { checked: true },
                content: [paragraph(text("Собрать идеи"))],
              },
              {
                type: "taskItem",
                attrs: { checked: false },
                content: [paragraph(text("Показать команде"))],
              },
            ],
          },
        ),
        card: doc(
          paragraph(
            text("Детали в заметке "),
            link("note", "NOTE_ID", "План спринта"),
          ),
        ),
        star: doc(paragraph(text("Полёт, стыковка и добыча ресурсов."))),
      },
    },
  );
  // Files through the dialogs main opens (answered with the demo picture).
  for (const [bridge, id] of [
    ["workspace", ids.menu],
    ["worlds", ids.mechanics],
    ["notes", notes.plan],
  ]) {
    await s.answerOpen(image);
    await page.evaluate(
      ([b, target]) => window[b].addFiles(target),
      [bridge, id],
    );
  }
  await s.answerOpen(path.join(root, "tests", "fixtures", "styles.fig"));
  await page.evaluate(() => window.design.importFiles());
  await page.evaluate(() =>
    window.workspace.mutate("settings.update", { showWelcome: false }),
  );
  return { ...ids, ...notes };
}

/** What the demo profile holds, read back through the bridges. */
async function demoCounts(page) {
  return page.evaluate(async () => {
    const tasks = await window.workspace.load(),
      worlds = await window.worlds.load(),
      notes = await window.notes.load(),
      design = await window.design.load();
    return {
      cards: tasks.cards.length,
      doneCards: tasks.cards.filter((c) => c.done).length,
      archivedCards: tasks.cards.filter((c) => c.archived).length,
      templates: tasks.cards.filter((c) => c.isTemplate).length,
      items: tasks.items.length,
      cardFiles: tasks.attachments.length,
      stars: worlds.nodes.length,
      links: worlds.links.length,
      starFiles: worlds.attachments.length,
      notes: notes.notes.filter((n) => !n.isTemplate).length,
      noteTemplates: notes.notes.filter((n) => n.isTemplate).length,
      noteFiles: notes.attachments.length,
      designs: design.documents.length,
    };
  });
}

module.exports = { seedDemo, demoCounts };
