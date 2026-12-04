// Electron scenario for agents on a design's layers (MCP design_inspect /
// design_edit): a real MCP client reads the editor's tools, the window opens
// the design from another section, an edit through the editor's own tools is
// kept as the design's new file, and a failing call keeps nothing. Isolated
// data under work/; needs npm run build:design-editor.
const assert = require("node:assert/strict");
const path = require("node:path");
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const {
  StdioClientTransport,
} = require("@modelcontextprotocol/sdk/client/stdio.js");
const { createSession, root } = require("./helpers/app.cjs");

const s = createSession("design-agent-test", { section: "tasks" });
const json = (result) => {
  assert.notEqual(result.isError, true, result.content[0].text);
  return JSON.parse(result.content[0].text);
};

s.run("DESIGN AGENT (editor tools over MCP on a design's layers)", async () => {
  await s.launch();
  const page = s.page;
  const designId = "6f2a7e1c-1111-4c3b-9d1e-0a1b2c3d4e5f";
  await page.evaluate(
    (id) => window.design.create(id, "Agent design"),
    designId,
  );
  const fileHash = () =>
    page.evaluate(
      async (id) =>
        (await window.design.load()).documents.find((d) => d.id === id)
          .fileHash,
      designId,
    );
  const client = new Client({ name: "design-agent-test", version: "1.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [path.join(root, "scripts", "mcp.cjs")],
      env: { ...process.env, MYWORKSPACE_DATA_DIR: s.dataDir },
      stderr: "inherit",
    }),
  );
  try {
    // 1. The editor's tools, with schemas on request.
    const tools = json(
      await client.callTool({ name: "design_editor_tools", arguments: {} }),
    );
    for (const name of [
      "get_page_tree",
      "update_node",
      "create_shape",
      "set_text",
    ])
      assert.ok(
        tools.some((t) => t.name === name),
        name + " is listed",
      );
    for (const name of ["search_web", "eval", "render"])
      assert.ok(!tools.some((t) => t.name === name), name + " is not offered");
    const [schema] = json(
      await client.callTool({
        name: "design_editor_tools",
        arguments: { tools: ["update_node"] },
      }),
    );
    assert.ok(schema.input.properties.x, "update_node takes x");

    // 2. An edit from the Tasks section: the window opens the design, the
    // editor creates the layers, the file is kept.
    const before = await fileHash();
    const idOf = (value) => JSON.stringify(value).match(/"id":"([^"]+)"/)[1];
    const edit = async (calls) =>
      json(
        await client.callTool({
          name: "design_edit",
          arguments: { designId, calls },
        }),
      );
    const [frame] = await edit([
      {
        tool: "create_shape",
        args: {
          type: "FRAME",
          name: "Agent screen",
          x: 0,
          y: 0,
          width: 400,
          height: 300,
        },
      },
    ]);
    await page.locator(".design-editor").waitFor();
    assert.notEqual(await fileHash(), before, "the edit is kept");
    const [text] = await edit([
      {
        tool: "create_shape",
        args: {
          type: "TEXT",
          name: "Title",
          x: 20,
          y: 20,
          parent_id: idOf(frame),
        },
      },
    ]);
    const ids = { frame: idOf(frame), text: idOf(text) };

    // 3. Reading it back, then changing it with the editor's own tools.
    json(
      await client.callTool({
        name: "design_edit",
        arguments: {
          designId,
          calls: [
            { tool: "set_text", args: { id: ids.text, text: "Привет" } },
            { tool: "update_node", args: { id: ids.frame, x: 120, y: 80 } },
          ],
        },
      }),
    );
    const [found, node] = json(
      await client.callTool({
        name: "design_inspect",
        arguments: {
          designId,
          calls: [
            { tool: "find_nodes", args: { name: "Agent screen" } },
            { tool: "get_node", args: { id: ids.text } },
          ],
        },
      }),
    );
    assert.match(JSON.stringify(found), /Agent screen/);
    assert.match(JSON.stringify(node), /Привет/);
    const refused = await client.callTool({
      name: "design_inspect",
      arguments: {
        designId,
        calls: [{ tool: "delete_nodes", args: { ids: [ids.frame] } }],
      },
    });
    assert.equal(refused.isError, true);

    // 4. A failing call keeps nothing of the calls before it.
    const kept = await fileHash();
    const failed = await client.callTool({
      name: "design_edit",
      arguments: {
        designId,
        calls: [
          { tool: "update_node", args: { id: ids.frame, x: 999 } },
          { tool: "update_node", args: { id: "999:999", x: 1 } },
        ],
      },
    });
    assert.equal(failed.isError, true);
    assert.equal(await fileHash(), kept, "nothing kept after an error");
    const [after] = json(
      await client.callTool({
        name: "design_inspect",
        arguments: {
          designId,
          calls: [{ tool: "get_node", args: { id: ids.frame } }],
        },
      }),
    );
    assert.match(JSON.stringify(after), /"x":120/);
    await page.screenshot({ path: path.join(s.dataDir, "design-agent.png") });
  } finally {
    await client.close();
  }
});
