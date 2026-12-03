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
