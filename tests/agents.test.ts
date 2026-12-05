// Agent access (MCP): the local server's guards and protocol, and the
// sections' read tools on real services with isolated data under work/.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { openTasks } from "./helpers/openTasks";
import { agentTool } from "../src/platform/agents/contracts";
import { createAgentServer } from "../src/platform/agents/main/agentServer";
import { tasksAgentTools } from "../src/features/tasks/infrastructure/agentTools";
import { worldsAgentTools } from "../src/features/worlds/infrastructure/agentTools";
import { WorldsService } from "../src/features/worlds/application/service";
import { SqliteWorldsRepository } from "../src/features/worlds/infrastructure/SqliteWorldsRepository";
import type { FileStoragePort } from "../src/platform/files/contracts";
import { tasksWriteTools } from "../src/features/tasks/infrastructure/agentWriteTools";
import { markdownToDocument } from "../src/platform/text/markdownToDocument";
import { documentToMarkdown } from "../src/platform/text/markdown";
import { linkedDocument } from "../src/platform/links/document";

const files: FileStoragePort = {
  ingest: async () => {
    throw new Error("no files here");
  },
  pasteImage: async () => null,
  open: async () => {},
};
const text = (value: string) =>
  JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: value }] }],
  });

async function startServer(dataDir: string) {
  const echo = agentTool({
    name: "test_echo",
    title: "Echo",
    description: "Returns its input.",
    input: z.object({ word: z.string().min(1) }),
    readOnly: true,
    run: ({ word }) => ({ word }),
  });
  const server = createAgentServer({
    dataDir,
    version: "test",
    tools: () => [echo],
    run: (fn) => fn(),
    message: (e) => (e instanceof Error ? e.message : String(e)),
    log: () => {},
  });
  await server.start();
  const connection = JSON.parse(
    fs.readFileSync(path.join(dataDir, "runtime", "agents.json"), "utf8"),
  );
  const call = (
    route: string,
    init: RequestInit & { headers?: Record<string, string> } = {},
  ) =>
    fetch(`http://127.0.0.1:${connection.port}${route}`, {
      ...init,
      headers: {
        authorization: "Bearer " + connection.token,
        "content-type": "application/json",
        ...init.headers,
      },
    });
  return { server, connection, call };
}

test("Agent server: token, local requests only, tools and calls", async () => {
  const dataDir = path.resolve("work", "agents-" + randomUUID());
  const { server, connection, call } = await startServer(dataDir);
  try {
    assert.equal(
      (await call("/v1/tools", { headers: { authorization: "Bearer x" } }))
        .status,
      401,
    );
    assert.equal(
      (await call("/v1/tools", { headers: { origin: "https://evil.example" } }))
        .status,
      403,
      "a browser page cannot call it",
    );
    const listed = await (await call("/v1/tools")).json();
    assert.equal(listed.protocol, 1);
    assert.deepEqual(
      listed.tools.map((t: { name: string }) => t.name),
      ["test_echo"],
    );
    assert.equal(listed.tools[0].inputSchema.properties.word.type, "string");
    const ok = await call("/v1/call", {
      method: "POST",
      body: JSON.stringify({ name: "test_echo", arguments: { word: "hi" } }),
    });
    assert.deepEqual(await ok.json(), { result: { word: "hi" } });
    const bad = await call("/v1/call", {
      method: "POST",
      body: JSON.stringify({ name: "test_echo", arguments: {} }),
    });
    assert.equal(bad.status, 400, "invalid input is an error, not a result");
    const unknown = await call("/v1/call", {
      method: "POST",
      body: JSON.stringify({ name: "nope" }),
    });
    assert.match((await unknown.json()).error, /Unknown tool/);
    // The tool list is kept for the bridge while the app is closed.
    assert.ok(fs.existsSync(path.join(dataDir, "runtime", "agent-tools.json")));
    // Turning access off closes the port and removes the connection file.
    assert.deepEqual(await server.setEnabled(false), {
      enabled: false,
      port: null,
    });
    assert.equal(
      fs.existsSync(path.join(dataDir, "runtime", "agents.json")),
      false,
    );
    await assert.rejects(fetch(`http://127.0.0.1:${connection.port}/v1/tools`));
    // Off is remembered: a new start does not listen.
    await server.start();
    assert.equal(server.status().port, null);
    await server.setEnabled(true);
    assert.ok(server.status().port);
  } finally {
    await server.stop();
  }
});

test("Agent tools read Tasks in order and Worlds as a tree with links", () => {
  const store = openTasks(path.resolve("work", "agent-tools-" + randomUUID()));
  try {
    let s = store.apply("board.create", { title: "Game" });
    const board = s.boards[0];
    const todo = s.lists.find((l) => l.boardId === board.id)!;
    store.apply("card.create", { listId: todo.id, title: "First" });
    s = store.apply("card.create", { listId: todo.id, title: "Second" });
    const second = s.cards.find((c) => c.title === "Second")!;
    store.apply("card.update", {
      id: second.id,
      description: text("Make it **work**"),
    });
    store.apply("checklist.create", { cardId: second.id, title: "Steps" });
    const tasks = tasksAgentTools(() => store.service);
    const run = (name: string, input: object) => {
      const tool = [...tasks, ...worldsTools].find((t) => t.name === name)!;
      return tool.run(tool.input.parse(input)) as never;
    };

    const worlds = new WorldsService(
      new SqliteWorldsRepository(store.db),
      files,
      randomUUID,
      () => new Date().toISOString(),
    );
    const worldsTools = worldsAgentTools(() => worlds);
    let w = worlds.execute({ type: "space.create", title: "Idea" });
    const space = w.spaces[0];
    w = worlds.execute({
      type: "node.create",
      spaceId: space.id,
      parentId: space.rootId,
      title: "Combat",
    });
    const combat = w.nodes.find((n) => n.title === "Combat")!;
    w = worlds.execute({
      type: "node.create",
      spaceId: space.id,
      parentId: combat.id,
      title: "Weapons",
    });
    w = worlds.execute({
      type: "node.create",
      spaceId: space.id,
      parentId: space.rootId,
      title: "Economy",
    });
    const economy = w.nodes.find((n) => n.title === "Economy")!;
    worlds.execute({
      type: "link.create",
      sourceId: combat.id,
      targetId: economy.id,
      label: "loot",
    });

    const boards = run("tasks_list_boards", {}) as { id: string }[];
    assert.equal(boards[0].id, board.id);
    const read = run("tasks_get_board", { boardId: board.id }) as {
      lists: {
        id: string;
        cards: { title: string; hasDescription: boolean }[];
      }[];
    };
    const list = read.lists.find((l) => l.id === todo.id)!;
    assert.deepEqual(
      list.cards.map((c) => c.title),
      ["First", "Second"],
    );
    assert.equal(list.cards[1].hasDescription, true);
    const card = run("tasks_get_card", { cardId: second.id }) as {
      description: string;
      checklists: { title: string }[];
    };
    assert.equal(card.description, "Make it **work**");
    assert.equal(card.checklists[0].title, "Steps");
    assert.throws(() => run("tasks_get_card", { cardId: "missing" }));

    const tree = run("worlds_get", { worldId: space.id }) as {
      root: { children: { title: string; children: { title: string }[] }[] };
      links: {
        from: { title: string };
        to: { title: string };
        label: string;
      }[];
    };
    assert.deepEqual(
      tree.root.children.map((c) => c.title),
      ["Combat", "Economy"],
    );
    assert.equal(tree.root.children[0].children[0].title, "Weapons");
    assert.deepEqual(tree.links[0], {
      id: tree.links[0].id as never,
      from: { id: combat.id, title: "Combat" },
      to: { id: economy.id, title: "Economy" },
      label: "loot",
    } as never);
  } finally {
    store.close();
  }
});

test("Markdown becomes a valid description and reads back the same", () => {
  const markdown = [
    "## Цель",
    "",
    "Сделать **бой** отзывчивым, см. [доку](https://example.com).",
    "",
    "- бег",
    "  - двойной прыжок",
    "- *атака*",
    "",
    "1. первое",
    "2. второе",
    "",
    "> цитата",
    "",
    "```",
    "code()",
    "```",
  ].join("\n");
  const document = markdownToDocument(markdown);
  assert.equal(linkedDocument.safeParse(document).success, true);
  assert.equal(documentToMarkdown(document).trim(), markdown);
  const lines = markdownToDocument("10300 $\n7065 грн");
  assert.deepEqual(
    JSON.parse(lines).content[0].content.map((n: { type: string }) => n.type),
    ["text", "hardBreak", "text"],
    "lines of a paragraph stay lines",
  );
  assert.equal(
    linkedDocument.safeParse(markdownToDocument("")).success,
    true,
    "empty text is an empty document",
  );
});

test("Agent plans: a board from a plan, cards, edits and archive", async () => {
  const store = openTasks(path.resolve("work", "agent-plans-" + randomUUID()));
  try {
    const tools = tasksWriteTools(() => store.service);
    const run = async (name: string, input: object) => {
      const tool = tools.find((t) => t.name === name)!;
      return (await tool.run(tool.input.parse(input))) as never;
    };
    const created = (await run("tasks_create_board", {
      title: "Платформер",
      labels: [{ title: "Код", color: "blue" }],
      lists: [
        {
          title: "Основа",
          cards: [
            {
              title: "Сделать управление",
              description: "Зачем: **важно**.",
              labels: ["код", "Срочно"],
              due: "2026-12-20",
              checklists: [
                {
                  title: "Шаги",
                  items: ["Бег", { title: "Прыжок", done: true }],
                },
              ],
            },
          ],
        },
        { title: "Арт" },
      ],
    })) as { boardId: string; lists: { id: string; cards: string[] }[] };
    let s = store.snapshot();
    const lists = s.lists.filter((l) => l.boardId === created.boardId);
    assert.deepEqual(
      lists
        .filter((l) => !l.archived)
        .sort((a, b) => a.position - b.position)
        .map((l) => l.title),
      ["Основа", "Арт"],
      "starter lists took the plan's titles",
    );
    assert.equal(
      lists.filter((l) => l.archived).length,
      1,
      "the unused starter is archived",
    );
    const cardId = created.lists[0].cards[0];
    const card = s.cards.find((c) => c.id === cardId)!;
    assert.equal(card.due, "2026-12-20");
    assert.equal(
      documentToMarkdown(card.description).trim(),
      "Зачем: **важно**.",
    );
    const labels = s.labels.filter((l) => l.boardId === created.boardId);
    assert.deepEqual(
      labels.map((l) => l.title),
      ["Код", "Срочно"],
      "declared labels keep their color, a new name is made on the board",
    );
    assert.equal(labels[0].color, "blue");
    assert.equal(s.cardLabels.filter((cl) => cl.cardId === cardId).length, 2);
    const items = s.items.filter((i) =>
      s.checklists.some((c) => c.cardId === cardId && c.id === i.checklistId),
    );
    assert.deepEqual(
      items.map((i) => [i.title, i.done]),
      [
        ["Бег", false],
        ["Прыжок", true],
      ],
    );

    // A plan with a bad card creates nothing.
    const boards = s.boards.length;
    await assert.rejects(
      run("tasks_create_board", {
        title: "Плохая",
        lists: [
          {
            title: "A",
            cards: [{ title: "ok" }, { title: "x", due: "2026-02-31" }],
          },
        ],
      }),
    );
    assert.equal(store.snapshot().boards.length, boards);

    await run("tasks_add_cards", {
      listId: created.lists[1].id,
      cards: [{ title: "Нарисовать героя" }],
    });
    await run("tasks_update_card", {
      cardId,
      done: true,
      removeLabels: ["срочно"],
      addLabels: ["Арт"],
    });
    s = store.snapshot();
    const now = s.cardLabels
      .filter((cl) => cl.cardId === cardId)
      .map((cl) => s.labels.find((l) => l.id === cl.labelId)!.title)
      .sort();
    assert.deepEqual(now, ["Арт", "Код"]);
    assert.equal(s.cards.find((c) => c.id === cardId)!.done, true);
    await run("tasks_move_card", {
      cardId,
      listId: created.lists[1].id,
      index: 0,
    });
    s = store.snapshot();
    assert.equal(
      s.cards
        .filter((c) => c.listId === created.lists[1].id)
        .sort((a, b) => a.position - b.position)[0].id,
      cardId,
    );
    await run("tasks_archive", { target: "card", id: cardId });
    assert.equal(
      store.snapshot().cards.find((c) => c.id === cardId)!.archived,
      true,
    );
    await run("tasks_archive", { target: "card", id: cardId, restore: true });
    assert.equal(
      store.snapshot().cards.find((c) => c.id === cardId)!.archived,
      false,
    );
  } finally {
    store.close();
  }
});

test("Agent tools: notes with checklists, labels and links; a world from a tree", async () => {
  const { NotesService } =
    await import("../src/features/notes/application/service");
  const { SqliteNotesRepository } =
    await import("../src/features/notes/infrastructure/SqliteNotesRepository");
  const { notesWriteTools } =
    await import("../src/features/notes/infrastructure/agentWriteTools");
  const { worldsWriteTools } =
    await import("../src/features/worlds/infrastructure/agentWriteTools");
  const { agentManifest } =
    await import("../src/platform/agents/main/agentServer");
  const store = openTasks(path.resolve("work", "agent-write-" + randomUUID()));
  try {
    new SqliteWorldsRepository(store.db);
    const notes = new NotesService(
      new SqliteNotesRepository(store.db),
      files,
      randomUUID,
      () => new Date().toISOString(),
    );
    const worlds = new WorldsService(
      new SqliteWorldsRepository(store.db),
      files,
      randomUUID,
      () => new Date().toISOString(),
    );
    const tools = [
      ...notesWriteTools(() => notes),
      ...worldsWriteTools(() => worlds),
    ];
    // Every tool's input becomes a JSON schema (the star tree is recursive).
    assert.ok(
      agentManifest(tools).every((t) => t.inputSchema.type === "object"),
    );
    const run = async (name: string, input: object) => {
      const tool = tools.find((t) => t.name === name)!;
      return (await tool.run(tool.input.parse(input))) as never;
    };

    const made = (await run("notes_create", {
      notes: [
        {
          title: "Покупки",
          text: "- [ ] Молоко\n- [x] Хлеб",
          labels: ["Дом"],
          color: "amber",
          pinned: true,
        },
        {
          title: "План",
          text: "См. [[Покупки]] и [[Нет такой]]",
          labels: ["дом"],
        },
      ],
    })) as { notes: string[] };
    let s = notes.load();
    assert.equal(s.labels.length, 1, "one label for both spellings");
    const shopping = s.notes.find((n) => n.id === made.notes[0])!;
    assert.equal(shopping.pinned, true);
    assert.equal(shopping.color, "amber");
    assert.match(shopping.plainText, /☐ Молоко/);
    assert.match(shopping.plainText, /☑ Хлеб/);
    const plan = JSON.parse(
      s.notes.find((n) => n.id === made.notes[1])!.document,
    );
    const inline = plan.content[0].content;
    assert.equal(inline[1].type, "noteLink");
    assert.equal(inline[1].attrs.id, made.notes[0]);
    assert.match(inline.at(-1).text, /\[\[Нет такой\]\]/);
    await assert.rejects(
      run("notes_create", {
        notes: [{ title: "ok" }, { title: "x".repeat(300) }],
      }),
    );
    assert.equal(notes.load().notes.length, 2, "a failed batch adds nothing");
    await run("notes_update", {
      noteId: made.notes[1],
      labels: [],
      text: "Новый текст",
    });
    await run("notes_archive", { noteId: made.notes[1] });
    s = notes.load();
    assert.ok(s.notes.find((n) => n.id === made.notes[1])!.archivedAt);

    const world = (await run("worlds_create", {
      title: "Tank Arena",
      text: "Суть: **танки**.",
      stars: [
        {
          title: "Бой",
          color: "violet",
          children: [{ title: "Стены" }, { title: "База" }],
        },
        { title: "Риски", color: "rose", children: [{ title: "Баланс" }] },
      ],
      links: [{ from: "Баланс", to: "Стены", label: "зависит от" }],
    })) as { worldId: string; rootId: string; stars: number };
    assert.equal(world.stars, 5);
    const w = worlds.load();
    const nodes = w.nodes.filter((n) => n.spaceId === world.worldId);
    assert.equal(nodes.length, 6);
    const wall = nodes.find((n) => n.title === "Стены")!;
    assert.equal(wall.color, "violet", "leaves take the branch color");
    assert.equal(w.links[0].label, "зависит от");
    assert.ok(
      nodes
        .filter((n) => n.parentId)
        .every((n) => n.position.x || n.position.y || n.position.z),
      "the stars were laid out",
    );
    await assert.rejects(
      run("worlds_create", {
        title: "Bad",
        stars: [{ title: "A" }],
        links: [{ from: "A", to: "Missing" }],
      }),
    );
    assert.equal(
      worlds.load().spaces.length,
      1,
      "a failed world leaves nothing",
    );
    await run("worlds_add_stars", {
      parentId: wall.id,
      stars: [{ title: "Кирпич" }],
    });
    await run("worlds_update_star", {
      starId: nodes.find((n) => n.title === "База")!.id,
      parentId: nodes.find((n) => n.title === "Риски")!.id,
      text: "Потеря базы — поражение.",
    });
    const after = worlds.load().nodes;
    assert.equal(
      after.find((n) => n.title === "База")!.parentId,
      nodes.find((n) => n.title === "Риски")!.id,
    );
    await run("worlds_update", { worldId: world.worldId, archived: true });
    assert.equal(worlds.load().spaces[0].archived, true);
  } finally {
    store.close();
  }
});

test("worlds_attach_images attaches local images to a star, the first as its cover", async () => {
  const { worldsWriteTools } =
    await import("../src/features/worlds/infrastructure/agentWriteTools");
  const dir = path.resolve("work", "agent-images-" + randomUUID());
  const store = openTasks(path.join(dir, "data"));
  try {
    fs.mkdirSync(dir, { recursive: true });
    const png = path.join(dir, "map.png"),
      jpg = path.join(dir, "sticker.jpg");
    fs.writeFileSync(png, "png");
    fs.writeFileSync(jpg, "jpg");
    let next = 0;
    const stored: FileStoragePort = {
      ...files,
      ingest: async (source) => ({
        hash: String(++next).padStart(64, "0"),
        name: path.basename(source),
        size: 3,
        mime: "image/png",
        hasPreview: false,
      }),
    };
    const worlds = new WorldsService(
      new SqliteWorldsRepository(store.db),
      stored,
      randomUUID,
      () => new Date().toISOString(),
    );
    const tools = worldsWriteTools(() => worlds);
    const run = async (name: string, input: object) => {
      const tool = tools.find((t) => t.name === name)!;
      return (await tool.run(tool.input.parse(input))) as never;
    };
    const { rootId } = (await run("worlds_create", { title: "Игра" })) as {
      rootId: string;
    };
    await assert.rejects(
      run("worlds_attach_images", { starId: rootId, paths: ["map.png"] }),
      /абсолютный путь/,
    );
    await assert.rejects(
      run("worlds_attach_images", {
        starId: rootId,
        paths: [path.join(dir, "notes.txt")],
      }),
      /PNG, JPEG/,
    );
    await assert.rejects(
      run("worlds_attach_images", {
        starId: rootId,
        paths: [png, path.join(dir, "missing.png")],
      }),
      /не найден/,
    );
    assert.equal(worlds.load().attachments.length, 0, "nothing is copied");
    const result = (await run("worlds_attach_images", {
      starId: rootId,
      paths: [png, jpg],
    })) as { files: { id: string; name: string }[]; coverId: string };
    assert.deepEqual(
      result.files.map((a) => a.name),
      ["map.png", "sticker.jpg"],
    );
    assert.equal(result.coverId, result.files[0].id);
    // A star that has a cover keeps it unless asked.
    const more = (await run("worlds_attach_images", {
      starId: rootId,
      paths: [jpg],
    })) as { coverId: string };
    assert.equal(more.coverId, result.files[0].id);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("worlds_remove_files and worlds_set_cover change only the star's own files", async () => {
  const { worldsWriteTools } =
    await import("../src/features/worlds/infrastructure/agentWriteTools");
  const { worldsAgentTools } =
    await import("../src/features/worlds/infrastructure/agentTools");
  const dir = path.resolve("work", "agent-star-files-" + randomUUID());
  const store = openTasks(path.join(dir, "data"));
  try {
    fs.mkdirSync(dir, { recursive: true });
    const images = ["boat.png", "turtle.png", "shark.png"].map((name) => {
      const file = path.join(dir, name);
      fs.writeFileSync(file, name);
      return file;
    });
    let next = 0;
    const stored: FileStoragePort = {
      ...files,
      ingest: async (source) => ({
        hash: String(++next).padStart(64, "0"),
        name: path.basename(source),
        size: 3,
        mime: "image/png",
        hasPreview: false,
      }),
    };
    const worlds = new WorldsService(
      new SqliteWorldsRepository(store.db),
      stored,
      randomUUID,
      () => new Date().toISOString(),
    );
    const tools = [
      ...worldsWriteTools(() => worlds),
      ...worldsAgentTools(() => worlds),
    ];
    const run = async (name: string, input: object) => {
      const tool = tools.find((t) => t.name === name)!;
      return (await tool.run(tool.input.parse(input))) as never;
    };
    type Files = { files: { id: string; name: string }[]; coverId: string };
    const { worldId, rootId } = (await run("worlds_create", {
      title: "Лодки",
      stars: [{ title: "Другая" }],
    })) as { worldId: string; rootId: string };
    const other = worlds.load().nodes.find((n) => n.title === "Другая")!;
    const own = (await run("worlds_attach_images", {
      starId: rootId,
      paths: images,
    })) as Files;
    const foreign = (await run("worlds_attach_images", {
      starId: other.id,
      paths: [images[0]],
    })) as Files;
    const [boat, turtle, shark] = own.files.map((f) => f.id);

    // worlds_get lists the files with ids only when asked.
    const plain = (await run("worlds_get", { worldId })) as {
      root: { attachments: number; files?: unknown };
    };
    assert.equal(plain.root.attachments, 3);
    assert.equal(plain.root.files, undefined);
    const listed = (await run("worlds_get", {
      worldId,
      withFiles: true,
    })) as { root: { files: { id: string; cover?: true }[] } };
    assert.deepEqual(
      listed.root.files.map((f) => [f.id, f.cover ?? false]),
      [
        [boat, true],
        [turtle, false],
        [shark, false],
      ],
    );

    await run("worlds_set_cover", { starId: rootId, attachmentId: shark });
    await assert.rejects(
      run("worlds_set_cover", {
        starId: rootId,
        attachmentId: foreign.files[0].id,
      }),
      /не принадлежит/,
    );
    // A foreign id rejects the whole call: nothing is detached.
    await assert.rejects(
      run("worlds_remove_files", {
        starId: rootId,
        attachmentIds: [turtle, foreign.files[0].id],
      }),
      /не принадлежат звезде/,
    );
    assert.equal(worlds.load().attachments.length, 4);

    const left = (await run("worlds_remove_files", {
      starId: rootId,
      attachmentIds: [turtle, shark],
    })) as Files;
    assert.deepEqual(
      left.files.map((f) => f.id),
      [boat],
    );
    assert.equal(left.coverId, null, "the removed cover is cleared");
    assert.equal(
      worlds.load().attachments.filter((a) => a.nodeId === other.id).length,
      1,
      "other stars keep their files",
    );
    assert.ok(
      images.every((file) => fs.existsSync(file)),
      "originals stay",
    );
    const cleared = (await run("worlds_set_cover", {
      starId: rootId,
      attachmentId: null,
    })) as Files;
    assert.equal(cleared.coverId, null);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("design_import accepts only an existing .fig by absolute path", async () => {
  const { designWriteTools } =
    await import("../src/features/design/infrastructure/agentWriteTools");
  const imported: string[] = [];
  const fake = {
    importFiles: async (paths: string[]) => void imported.push(...paths),
    execute: () => ({ documents: [] }),
  } as never;
  const tool = designWriteTools(() => fake).find(
    (t) => t.name === "design_import",
  )!;
  const run = (input: object) =>
    tool.run(tool.input.parse(input)) as Promise<unknown>;
  await assert.rejects(run({ path: "relative/board.fig" }), /абсолютный путь/);
  await assert.rejects(
    run({ path: path.resolve("work", "board.png") }),
    /абсолютный путь/,
  );
  await assert.rejects(
    run({ path: path.resolve("work", "missing-" + randomUUID() + ".fig") }),
    /не найден/,
  );
  const file = path.resolve("work", "agent-" + randomUUID() + ".fig");
  fs.writeFileSync(file, "fig");
  try {
    const result = (await run({ path: file })) as { designId: string };
    assert.deepEqual(imported, [file]);
    assert.ok(result.designId);
  } finally {
    fs.rmSync(file, { force: true });
  }
});
