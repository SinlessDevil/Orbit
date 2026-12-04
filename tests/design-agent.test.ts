// Agents on a design's layers (MCP design_inspect / design_edit): the main
// side of the request to the window, and how calls are checked before they go.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  createDesignEditorAgent,
  readEditorTools,
  type EditorToolInfo,
} from "../src/features/design/infrastructure/editorAgent";
import {
  designEditorTools,
  prepareCalls,
} from "../src/features/design/infrastructure/agentEditorTools";
import type { DesignAgentRequest } from "../src/features/design/contracts";

const tools: EditorToolInfo[] = [
  { name: "get_page_tree", description: "", mutates: false, input: {} },
  { name: "update_node", description: "", mutates: true, input: {} },
  { name: "set_image_fill", description: "", mutates: true, input: {} },
];

test("the window's answer resolves the request it names", async () => {
  const sent: DesignAgentRequest[] = [];
  const agent = createDesignEditorAgent({
    send: (r) => {
      sent.push(r);
      return true;
    },
  });
  const calls = [{ tool: "get_page_tree", args: {} }];
  const result = agent.run("d1", calls, false);
  assert.equal(sent.length, 1);
  assert.deepEqual(
    { designId: sent[0].designId, calls: sent[0].calls, save: sent[0].save },
    { designId: "d1", calls, save: false },
  );
  agent.reply({ id: "someone else", results: [] });
  agent.reply({ id: sent[0].id, results: [{ ok: 1 }] });
  assert.deepEqual(await result, [{ ok: 1 }]);
});

test("an error, a missing window or no answer reject the request", async () => {
  let last: DesignAgentRequest | null = null;
  const agent = createDesignEditorAgent({
    send: (r) => {
      last = r;
      return true;
    },
    timeoutMs: 30,
  });
  const failing = agent.run("d1", [], true);
  agent.reply({ id: last!.id, error: "Node not found: 1:2" });
  await assert.rejects(failing, /Node not found/);
  await assert.rejects(agent.run("d1", [], false), /не ответило/);
  assert.throws(() => agent.reply({ id: 1 }));
  const closed = createDesignEditorAgent({ send: () => false });
  await assert.rejects(closed.run("d1", [], false), /не открыто/);
});

test("calls name known tools; reading refuses edits; images come by path", () => {
  assert.throws(
    () => prepareCalls([{ tool: "nope", args: {} }], tools, false),
    /Неизвестный инструмент/,
  );
  assert.throws(
    () => prepareCalls([{ tool: "update_node", args: {} }], tools, true),
    /design_edit/,
  );
  assert.equal(
    prepareCalls([{ tool: "get_page_tree", args: {} }], tools, false).mutates,
    false,
  );
  const dir = fs.mkdtempSync(path.join("work", "design-agent-"));
  try {
    const png = path.resolve(dir, "a.png");
    fs.writeFileSync(png, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const { calls, mutates } = prepareCalls(
      [{ tool: "set_image_fill", args: { id: "1:2", image_path: png } }],
      tools,
      false,
    );
    assert.equal(mutates, true);
    assert.deepEqual(calls[0].args, {
      id: "1:2",
      image_data: "data:image/png;base64,iVBORw==",
    });
    assert.throws(
      () =>
        prepareCalls(
          [{ tool: "set_image_fill", args: { id: "1", image_path: "a.png" } }],
          tools,
          false,
        ),
      /абсолютный путь/,
    );
    const manifest = path.join(dir, "agent-tools.json");
    fs.writeFileSync(manifest, JSON.stringify(tools));
    assert.deepEqual(readEditorTools(manifest), tools);
    assert.throws(
      () => readEditorTools(path.join(dir, "missing.json")),
      /build:design-editor/,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("design_inspect sends only reading calls and keeps nothing", async () => {
  const runs: unknown[][] = [];
  const agent = {
    run: async (...args: unknown[]) => {
      runs.push(args);
      return ["tree"];
    },
    reply: () => {},
  };
  const [list, inspect, edit] = designEditorTools(
    () => agent,
    () => tools,
  );
  assert.deepEqual(
    (await list.run({})) as unknown[],
    tools.map((t) => ({ name: t.name, changes: t.mutates, description: "" })),
  );
  await inspect.run({
    designId: "d1",
    calls: [{ tool: "get_page_tree", args: {} }],
  });
  await edit.run({
    designId: "d1",
    calls: [{ tool: "update_node", args: { id: "1:2", x: 10 } }],
  });
  assert.deepEqual(runs, [
    ["d1", [{ tool: "get_page_tree", args: {} }], false],
    ["d1", [{ tool: "update_node", args: { id: "1:2", x: 10 } }], true],
  ]);
  assert.equal(inspect.readOnly, true);
  assert.equal(edit.readOnly, false);
});
