// Memory of the Design editor: the app's processes without the editor, with a
// design open, after closing it, and after opening and closing five designs
// in a row (the editor frame must not pile up). Prints MB per process type;
// fails if closing does not give the editor's memory back. Chromium ends the
// editor's process 5-15 s after its frame is removed, so "closed" waits.
// Isolated data under work/; needs npm run build:design-editor.
const assert = require("node:assert/strict");
const { createSession } = require("./design/helpers.cjs");

const s = createSession("design-memory");
const settle = () => s.page.waitForTimeout(4000);
/** Memory once the closed editor's process has ended (at most 30 s). */
async function afterClose(limit) {
  const until = Date.now() + 30000;
  for (;;) {
    const m = await s.memory();
    if (m.total < limit || Date.now() > until) return m;
    await s.page.waitForTimeout(1000);
  }
}

s.run("DESIGN MEMORY", async () => {
  await s.launch();
  await s.page.getByText("Здесь будут ваши макеты").waitFor();
  await settle();
  const idle = await s.memory();

  await s.createDesign("Замер 1");
  await s.drawRectangle();
  await settle();
  const open = await s.memory();
  await s.backToList();
  const closed = await afterClose(idle.total + 150);

  for (let i = 2; i <= 6; i++) {
    await s.createDesign("Замер " + i);
    await s.backToList();
  }
  const afterFive = await afterClose(idle.total + 150);

  const rows = { idle, open, closed, afterFive };
  for (const [name, m] of Object.entries(rows))
    console.log(name.padEnd(10), String(m.total).padStart(5), "MB", m.byType);
  // The editor frame is gone after closing (within the noise of the rest).
  assert.ok(open.total - idle.total > 100, "the editor was not measured");
  assert.ok(
    closed.total < idle.total + 150,
    "closing the editor kept its memory",
  );
  assert.ok(
    afterFive.total < idle.total + 150,
    "opening designs in a row keeps memory",
  );
});
