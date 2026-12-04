// Electron scenario for agent access (MCP): a real MCP client starts the
// bridge scripts/mcp.cjs as Claude Code does, lists the tools and reads the
// running app; Settings turn access off and on; with the app closed the
// tools are still listed and a call asks to open the app. Isolated data
// under work/.
const assert = require("node:assert/strict");
const path = require("node:path");
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const {
  StdioClientTransport,
} = require("@modelcontextprotocol/sdk/client/stdio.js");
const { createSession, root } = require("./helpers/app.cjs");

const s = createSession("agents-test", { section: "tasks" });
const settings = () => s.page.getByRole("dialog", { name: "Настройки" });

async function connect() {
  const client = new Client({ name: "agents-test", version: "1.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [path.join(root, "scripts", "mcp.cjs")],
      env: { ...process.env, MYWORKSPACE_DATA_DIR: s.dataDir },
      stderr: "inherit",
    }),
  );
  return client;
}
const json = (result) => JSON.parse(result.content[0].text);

s.run(
  "AGENTS (MCP bridge, read tools, Settings switch, closed app)",
  async () => {
    await s.launch();
    const page = s.page;
    const boardId = await page.evaluate(async () => {
      let st = await window.workspace.mutate("board.create", { title: "Game" });
      st = await window.workspace.mutate("card.create", {
        listId: st.lists[0].id,
        title: "Prototype the combat",
      });
      return st.boards[0].id;
    });
    const client = await connect();
    try {
      // 1. The tools of every section.
      const names = (await client.listTools()).tools.map((t) => t.name);
      for (const name of [
        "workspace_overview",
        "tasks_list_boards",
        "tasks_get_board",
        "tasks_get_card",
        "worlds_list",
        "worlds_get",
        "notes_list",
        "notes_get",
        "design_list",
      ])
        assert.ok(names.includes(name), name + " is listed");

      // 2. Reading the running app.
      const overview = json(
        await client.callTool({ name: "workspace_overview", arguments: {} }),
      );
      assert.equal(overview.language, "ru");
      assert.equal(overview.tasks.boards[0].title, "Game");
      const board = json(
        await client.callTool({
          name: "tasks_get_board",
          arguments: { boardId },
        }),
      );
      assert.ok(
        board.lists.some((l) =>
          l.cards.some((c) => c.title === "Prototype the combat"),
        ),
      );
      const missing = await client.callTool({
        name: "tasks_get_board",
        arguments: { boardId: "nope" },
      });
      assert.equal(missing.isError, true);
      assert.match(missing.content[0].text, /Доска не найдена/);

      // 2b. Writing Tasks: the guide, a whole board from a plan in one call;
      // the window shows it without a reload; "delete" archives.
      const guide = await client.callTool({
        name: "workspace_guide",
        arguments: { section: "tasks" },
      });
      assert.match(guide.content[0].text, /tasks_create_board/);
      const created = json(
        await client.callTool({
          name: "tasks_create_board",
          arguments: {
            title: "Платформер",
            labels: [{ title: "Код", color: "blue" }],
            lists: [
              {
                title: "Основа",
                cards: [
                  {
                    title: "Сделать управление",
                    description: "Готово, когда: **прыжок** отзывчивый.",
                    labels: ["Код"],
                    checklists: [{ title: "Шаги", items: ["Бег", "Прыжок"] }],
                  },
                ],
              },
              { title: "Арт", cards: [{ title: "Нарисовать героя" }] },
            ],
          },
        }),
      );
      await page
        .locator(".board-nav-item")
        .filter({ hasText: "Платформер" })
        .click();
      await page.getByText("Сделать управление").waitFor();
      await page.screenshot({ path: path.join(s.dataDir, "agent-board.png") });
      const read = json(
        await client.callTool({
          name: "tasks_get_card",
          arguments: { cardId: created.lists[0].cards[0] },
        }),
      );
      assert.equal(read.description, "Готово, когда: **прыжок** отзывчивый.");
      assert.deepEqual(read.labels, ["Код"]);
      assert.equal(read.checklists[0].items.length, 2);
      await client.callTool({
        name: "tasks_archive",
        arguments: { target: "card", id: created.lists[1].cards[0] },
      });
      const after = json(
        await client.callTool({
          name: "tasks_get_board",
          arguments: { boardId: created.boardId },
        }),
      );
      assert.deepEqual(
        after.lists.map((l) => [l.title, l.cards.length]),
        [
          ["Основа", 1],
          ["Арт", 0],
        ],
      );

      // 3. Settings: the section shows the port; turning it off stops calls.
      await page
        .getByRole("button", { name: "Настройки", exact: true })
        .click();
      const allow = settings().getByRole("checkbox", {
        name: "Разрешить агентам работать с приложением",
      });
      assert.equal(await allow.isChecked(), true);
      await settings()
        .getByText(/порт \d+/)
        .waitFor();
      await page.screenshot({ path: path.join(s.dataDir, "settings.png") });
      await allow.uncheck();
      await settings().getByText("Агенты не могут подключиться.").waitFor();
      const off = await client.callTool({
        name: "workspace_overview",
        arguments: {},
      });
      assert.equal(off.isError, true);
      assert.match(off.content[0].text, /turned off/);
      await allow.check();
      await settings()
        .getByText(/порт \d+/)
        .waitFor();
      assert.equal(
        (await client.callTool({ name: "worlds_list", arguments: {} })).isError,
        undefined,
      );

      // 4. The app closed: tools still listed, calls ask to open it.
      await s.close();
      assert.ok(
        (await client.listTools()).tools.some((t) => t.name === "notes_get"),
      );
      const closed = await client.callTool({
        name: "workspace_overview",
        arguments: {},
      });
      assert.equal(closed.isError, true);
      assert.match(closed.content[0].text, /not running/);
    } finally {
      await client.close();
    }
  },
);
