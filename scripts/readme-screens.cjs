// Captures the README screenshots in English on isolated demo data:
// Welcome, a Tasks board, the Notes grid, a game world in 3D and as a
// document, and Design with a board made of the other screenshots. Writes
// docs/screenshots/*.png (and copies into work/screens/readme).
// Usage: npm run build && node scripts/readme-screens.cjs
// The Design shot needs the editor build (npm run build:design-editor) and
// its checkout with Bun in work/op (see the workspace-design skill); without
// them it is skipped and the old design.png stays.
// Resources: README_LIBRARY=<a catalog folder> (e.g. data/library/VFX) adds
// the Resources grid searched for README_QUERY (default "fire") and an open
// item (README_RESOURCE, default "CFXR2 Firewall A"); only the manifests and previews are copied into the isolated
// data, never the asset files. Without it the old resources shots stay.
// Uses an isolated data directory under work/; never writes user data.
const { _electron: electron } = require("playwright");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
const root = path.resolve(__dirname, "..");
const out = path.join(root, "docs", "screenshots");
const copies = path.join(root, "work", "screens", "readme");
const dataDir = path.join(root, "work", "readme-screens-" + Date.now());
require("./helpers/cleanup.cjs").removeOnPass(dataDir);
fs.mkdirSync(copies, { recursive: true });
fs.mkdirSync(dataDir, { recursive: true });

const VIEWPORT = { width: 1584, height: 890 };
const photos = path.join(root, "src", "renderer", "assets", "orbit");

/**
 * A copy of a library catalog with what the grid shows: catalog.json,
 * instruction.md, each item's manifest, preview, poster and variant
 * pictures; shared files only by name (empty), asset files not at all.
 */
function copyCatalog(from, to) {
  const copy = (rel) => {
    const src = path.join(from, rel);
    if (!fs.existsSync(src)) return;
    fs.mkdirSync(path.dirname(path.join(to, rel)), { recursive: true });
    fs.copyFileSync(src, path.join(to, rel));
  };
  copy("catalog.json");
  copy("instruction.md");
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(from, rel), {
      withFileTypes: true,
    })) {
      const child = rel ? path.join(rel, e.name) : e.name;
      if (!e.isDirectory()) continue;
      if (child === "_Shared") {
        const names = (r) => {
          for (const x of fs.readdirSync(path.join(from, r), {
            withFileTypes: true,
          })) {
            const c = path.join(r, x.name);
            if (x.isDirectory()) names(c);
            else {
              fs.mkdirSync(path.dirname(path.join(to, c)), { recursive: true });
              fs.writeFileSync(path.join(to, c), "");
            }
          }
        };
        names(child);
        continue;
      }
      const manifest = path.join(from, child, "manifest.json");
      if (!fs.existsSync(manifest)) {
        walk(child);
        continue;
      }
      const m = JSON.parse(fs.readFileSync(manifest, "utf8"));
      for (const file of [
        "manifest.json",
        m.preview,
        m.poster,
        ...(m.variants ?? []).flatMap((v) => [v.preview, v.poster]),
      ])
        if (typeof file === "string") copy(path.join(child, file));
    }
  };
  walk("");
}

/** A Tiptap document from paragraphs and "- " bullet lines. */
function doc(...lines) {
  const content = [];
  for (const line of lines) {
    const item = (t) => ({
      type: "listItem",
      content: [{ type: "paragraph", content: [{ type: "text", text: t }] }],
    });
    if (line.startsWith("- ")) {
      const last = content.at(-1);
      if (last?.type === "bulletList") last.content.push(item(line.slice(2)));
      else content.push({ type: "bulletList", content: [item(line.slice(2))] });
    } else
      content.push({
        type: "paragraph",
        content: [{ type: "text", text: line }],
      });
  }
  return JSON.stringify({ type: "doc", content });
}

// A small game design document: branches with leaves, texts and pictures.
const WORLD = {
  title: "Starfall Odyssey",
  text: [
    "A cozy space exploration game: fly between small planets, meet their keepers and rebuild a broken star map.",
    "- Platform: PC and Steam Deck",
    "- Session: 20–40 minutes",
  ],
  branches: [
    {
      title: "Concept",
      color: "amber",
      text: ["The pitch, the audience and what makes the game different."],
      leaves: [
        [
          "Pitch",
          "Restore the star map one constellation at a time.",
          "galaxy",
        ],
        ["Audience", "Players who like calm puzzles and exploration.", null],
      ],
    },
    {
      title: "Core loop",
      color: "violet",
      text: ["Explore a planet, solve its puzzle, earn a star shard."],
      leaves: [
        ["Exploration", "Short hand-made planets with secrets.", "mountains"],
        ["Puzzles", "Light, gravity and orbit puzzles.", null],
        ["Rewards", "Star shards unlock new routes on the map.", null],
      ],
    },
    {
      title: "Characters",
      color: "rose",
      text: ["Every planet has a keeper with a small story."],
      leaves: [
        ["The Pilot", "Curious, quiet, collects stories.", null],
        ["Keepers", "Ten keepers, one per planet.", "leaves"],
      ],
    },
    {
      title: "Art & audio",
      color: "mint",
      text: ["Soft lighting, pastel planets, a calm ambient score."],
      leaves: [
        ["Style", "Low-poly shapes, painted skies.", "dunes"],
        ["Music", "One theme that changes per planet.", null],
      ],
    },
  ],
};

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
    const pick = (file) =>
      app.evaluate(({ dialog }, f) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [f],
        });
      }, file);
    const photo = (name) => {
      const file = path.join(dataDir, name + "-" + Date.now() + ".webp");
      fs.copyFileSync(path.join(photos, name + ".webp"), file);
      return file;
    };
    const shot = async (file) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1300); // entrance animations settle
      const target = path.join(out, file + ".png");
      await page.screenshot({ path: target });
      fs.copyFileSync(target, path.join(copies, file + ".png"));
    };
    const section = (name) =>
      page.getByRole("button", { name, exact: true }).click();

    await page.waitForSelector(".welcome-start", { timeout: 20000 });
    await mutate("settings.update", { language: "en" });
    await page.reload();
    await page.waitForSelector(".welcome-start");
    await shot("welcome");

    // Tasks: a board with labels, due dates, covers and done cards.
    let s = await mutate("board.create", { title: "Starfall Odyssey" });
    const board = s.boards.at(-1);
    const [todo, progress, done] = s.lists.filter(
      (l) => l.boardId === board.id,
    );
    await mutate("list.update", { id: todo.id, title: "To do" });
    await mutate("list.update", { id: progress.id, title: "In progress" });
    await mutate("list.update", { id: done.id, title: "Done" });
    const label = async (title, color) =>
      (await mutate("label.create", { boardId: board.id, title, color })).labels
        .filter((l) => l.title === title)
        .at(-1).id;
    const labels = {
      Design: await label("Design", "sage"),
      Code: await label("Code", "blue"),
      Art: await label("Art", "violet"),
      Audio: await label("Audio", "gray"),
    };
    const card = async (list, title, tag, due, isDone, image) => {
      s = await mutate("card.create", { listId: list.id, title });
      const id = s.cards.filter((c) => c.title === title).at(-1).id;
      await mutate("card.update", {
        id,
        due,
        done: isDone,
        description: doc("Details in the game design document."),
      });
      await mutate("card.label", {
        cardId: id,
        labelId: labels[tag],
        enabled: true,
      });
      if (image) {
        await pick(photo(image));
        await page.evaluate((cardId) => window.workspace.addFiles(cardId), id);
      }
    };
    await card(
      todo,
      "Gravity puzzle prototype",
      "Code",
      "2027-02-02",
      false,
      "mountains",
    );
    await card(
      todo,
      "Keeper dialogue pass",
      "Design",
      "2027-02-10",
      false,
      null,
    );
    await card(
      todo,
      "Ambient theme sketches",
      "Audio",
      "2027-02-14",
      false,
      null,
    );
    await card(
      progress,
      "Planet art direction",
      "Art",
      "2027-01-28",
      false,
      "galaxy",
    );
    await card(
      progress,
      "Star map navigation",
      "Code",
      "2027-01-30",
      false,
      null,
    );
    await card(
      done,
      "Core loop on paper",
      "Design",
      "2027-01-15",
      true,
      "leaves",
    );
    await card(done, "Project setup", "Code", "2027-01-12", true, null);

    // Notes: labels, colors, pins and a cover.
    await page.evaluate(async () => {
      const api = window.notes;
      for (const [name, color] of [
        ["Game", "violet"],
        ["Travel", "amber"],
        ["Ideas", "blue"],
      ]) {
        await api.execute({ type: "label.create", name });
        const l = (await api.load()).labels.find((x) => x.name === name);
        await api.execute({ type: "label.update", id: l.id, color });
      }
    });
    const notes = [
      [
        "Boss ideas",
        [
          "Three phases: shield, summon, fury.",
          "Each phase changes the music and the arena.",
        ],
        "violet",
        ["Game"],
        true,
        "galaxy",
      ],
      ["Groceries", ["Milk, bread, coffee, apples"], "sage", [], true, null],
      [
        "Trip to Rome",
        [
          "Tickets by the 15th, a hotel in Trastevere, the Vatican museums in the morning.",
        ],
        "amber",
        ["Travel"],
        false,
        null,
      ],
      [
        "",
        ["Try one-handed controls on the phone"],
        "default",
        ["Ideas"],
        false,
        null,
      ],
      [
        "Winter reading",
        ["Dune", "The Three-Body Problem", "Hyperion"],
        "blue",
        [],
        false,
        null,
      ],
      [
        "Weekly retro",
        ["Went well: the combat prototype.", "To improve: fewer meetings."],
        "rose",
        ["Game"],
        false,
        null,
      ],
    ];
    for (const [title, text, color, names, pin, cover] of [
      ...notes,
    ].reverse()) {
      const id = await page.evaluate(
        async ([title, document, color, names, pin]) => {
          const api = window.notes;
          const labels = (await api.load()).labels;
          const id = crypto.randomUUID();
          await api.execute({
            type: "note.create",
            id,
            title,
            document,
            labelIds: labels
              .filter((l) => names.includes(l.name))
              .map((l) => l.id),
          });
          if (color !== "default")
            await api.execute({ type: "note.update", id, color });
          if (pin) await api.execute({ type: "note.pin", id, pinned: true });
          return id;
        },
        [title, doc(...text), color, names, pin],
      );
      if (cover) {
        await pick(photo(cover));
        await page.evaluate((noteId) => window.notes.addFiles(noteId), id);
      }
    }

    // Worlds: the game design document as a world.
    const execute = (command) =>
      page.evaluate((c) => window.worlds.execute(c), command);
    s = await execute({ type: "space.create", title: WORLD.title });
    const space = s.spaces.at(-1);
    await execute({
      type: "node.update",
      id: space.rootId,
      document: doc(...WORLD.text),
    });
    const addPicture = async (nodeId, name) => {
      await pick(photo(name));
      await page.evaluate((id) => window.worlds.addFiles(id), nodeId);
    };
    await addPicture(space.rootId, "galaxy");
    const branchIds = [];
    let i = 0;
    for (const branch of WORLD.branches) {
      const angle = (i++ / WORLD.branches.length) * Math.PI * 2;
      s = await execute({
        type: "node.create",
        spaceId: space.id,
        parentId: space.rootId,
        title: branch.title,
        position: { x: Math.cos(angle) * 400, y: Math.sin(angle) * 260, z: 0 },
      });
      const node = s.nodes.filter((n) => n.title === branch.title).at(-1);
      branchIds.push(node.id);
      await execute({
        type: "node.update",
        id: node.id,
        color: branch.color,
        document: doc(...branch.text),
      });
      let j = 0;
      for (const [title, text, picture] of branch.leaves) {
        const a = angle + (j++ - 1) * 0.6;
        s = await execute({
          type: "node.create",
          spaceId: space.id,
          parentId: node.id,
          title,
          position: {
            x: node.position.x + Math.cos(a) * 200,
            y: node.position.y + Math.sin(a) * 160,
            z: 40 * j,
          },
        });
        const leaf = s.nodes.filter((n) => n.title === title).at(-1);
        await execute({
          type: "node.update",
          id: leaf.id,
          document: doc(text),
        });
        if (picture) await addPicture(leaf.id, picture);
      }
    }
    await execute({
      type: "link.create",
      sourceId: branchIds[1],
      targetId: branchIds[3],
      label: "sets the mood",
    });

    await mutate("settings.update", {
      showWelcome: false,
      lastBoardId: board.id,
    });
    await page.reload();
    await page.locator(".board-column").first().waitFor();
    await shot("tasks");

    await section("Notes");
    await page.getByRole("button", { name: "Open note Boss ideas" }).waitFor();
    await page.waitForFunction(
      () => document.querySelector(".note-card-cover img")?.naturalWidth > 0,
    );
    await shot("notes");

    await section("Worlds");
    await page.locator('[data-testid="space-3d"] canvas').waitFor();
    await page.getByRole("button", { name: "Arrange", exact: true }).click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Fit all" }).click();
    await page.waitForTimeout(1500);
    for (let zoom = 0; zoom < 1; zoom++) {
      await page.getByRole("button", { name: "Zoom in", exact: true }).click();
      await page.waitForTimeout(400);
    }
    await shot("worlds");
    await page.getByRole("button", { name: "Document", exact: true }).click();
    await page.locator('[data-testid="world-document"]').waitFor();
    await shot("worlds-document");

    // Resources: the user's catalog (previews only) as a grid and an open item.
    const library = process.env.README_LIBRARY;
    if (library && fs.existsSync(path.join(library, "catalog.json"))) {
      copyCatalog(
        library,
        path.join(dataDir, "library", path.basename(library)),
      );
      await section("Resources");
      const search = page.getByRole("textbox", { name: "Search resources" });
      await search.fill(process.env.README_QUERY || "fire");
      const pictures = () =>
        page.waitForFunction(() =>
          [...document.querySelectorAll(".resource-tile img")].every(
            (i) => i.complete && i.naturalWidth > 0,
          ),
        );
      await page.locator(".resource-tile img").first().waitFor();
      await pictures();
      await shot("resources");
      const name = process.env.README_RESOURCE || "CFXR2 Firewall A";
      await page.locator(".resource-tile", { hasText: name }).first().click();
      await page
        .locator(".resource-files li", { hasText: "." })
        .first()
        .waitFor();
      await page.waitForTimeout(1500);
      await pictures();
      await shot("resources-item");
    } else
      console.log(
        "Resources shots skipped: set README_LIBRARY to a catalog folder.",
      );

    // Design: a board of the screens above, built with the editor's packages.
    const op = path.join(root, "work", "op");
    const bun = path.join(
      execFileSync("npm prefix -g", { shell: true }).toString().trim(),
      "node_modules",
      "bun",
      "bin",
      "bun.exe",
    );
    if (
      fs.existsSync(path.join(root, "design-editor")) &&
      fs.existsSync(op) &&
      fs.existsSync(bun)
    ) {
      const spec = {
        title: "Orbit screens",
        sections: [
          {
            title: "Orbit — screens",
            columns: 2,
            images: [
              ["01 Welcome", "welcome"],
              ["02 Tasks", "tasks"],
              ["03 Notes", "notes"],
              ["04 Worlds", "worlds"],
            ].map(([name, file]) => ({
              name,
              path: path.join(out, file + ".png"),
            })),
          },
        ],
      };
      const specFile = path.join(dataDir, "board.json");
      const fig = path.join(dataDir, "Orbit screens.fig");
      fs.writeFileSync(specFile, JSON.stringify(spec));
      fs.copyFileSync(
        path.join(__dirname, "design-editor", "board-from-images.ts"),
        path.join(op, "board-from-images.ts"),
      );
      execFileSync(bun, ["run", "board-from-images.ts", specFile, fig], {
        cwd: op,
        stdio: "inherit",
      });
      await section("Design");
      await page.locator(".design-tools").waitFor();
      await pick(fig);
      await page.evaluate(() => window.design.importFiles());
      await page.reload();
      await section("Design");
      await page.locator(".design-card").first().click();
      await page
        .locator(".design-editor-stage iframe.is-ready")
        .waitFor({ timeout: 30000 });
      await page.waitForTimeout(2500);
      await shot("design");
    } else console.log("Design shot skipped: no editor build, work/op or Bun.");
    console.log("README screenshots saved to", out);
  } finally {
    if (app) await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
