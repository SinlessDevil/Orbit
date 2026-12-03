// Electron scenario for editing in the Design section: a new design opens in
// the bundled editor with Orbit colors, the app language and trimmed menus;
// drawing autosaves, leaving the section keeps unsaved edits, the card shows
// the saved picture, the design reopens after a restart and history restores
// an earlier file. Files, trash and export: design-files-test.cjs.
// Isolated data under work/; needs npm run build:design-editor.
const assert = require("node:assert/strict");
const { createSession } = require("./helpers/design.cjs");

const s = createSession("design-test");

/** Item labels of one top menu, opened from the main menu (≡). */
async function menuItems(name) {
  const frame = s.editorFrame();
  await frame.locator("[data-test-id=app-main-menu]").click();
  await frame.getByRole("menuitem", { name, exact: true }).first().hover();
  await s.page.waitForTimeout(400);
  const labels = await frame.evaluate(() =>
    [
      ...[...document.querySelectorAll("[role=menu]")]
        .at(-1)
        .querySelectorAll("[role=menuitem]"),
    ].map((m) => m.textContent.trim()),
  );
  await s.page.keyboard.press("Escape");
  await s.page.keyboard.press("Escape");
  return labels.join(" | ");
}

async function editorLooksLikeOrbit() {
  const frame = s.editorFrame();
  const panel = await frame.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--color-panel")
      .trim(),
  );
  assert.equal(panel, "#1a1f29");
  // Figma-like: a dark page for a new design, one header row, no Code tab,
  // statuses or document section, no comment tool.
  const ui = await frame.evaluate(() => ({
    text:
      document.body.innerText +
      [...document.querySelectorAll("input")].map((i) => i.value).join(" "),
    logo: !!document.querySelector("[data-test-id=app-logo]"),
    toggle: !!document.querySelector("[data-test-id=app-toggle-ui]"),
    code: !!document.querySelector("[data-test-id=properties-tab-code]"),
    lint: !!document.querySelector("[data-test-id=properties-tab-lint]"),
  }));
  assert.match(ui.text, /121722/);
  assert.equal(ui.logo, false);
  assert.equal(ui.toggle, true);
  assert.equal(ui.code, false);
  assert.equal(ui.lint, false);
  assert.doesNotMatch(ui.text, /Ready for dev|Цветовой профиль/);
  assert.equal(
    await frame.getByRole("button", { name: "Комментарий" }).count(),
    0,
  );
  // The editor bar starts where every section's header does.
  const barPadding = await s.page
    .locator(".design-editor-bar")
    .evaluate((el) => getComputedStyle(el).paddingLeft);
  assert.equal(barPadding, "36px");
  // Figma-like: one main menu button (≡) and no menubar.
  assert.equal(await frame.locator("[data-test-id^=menubar-]").count(), 0);
  const file = await menuItems("Файл");
  assert.match(file, /Сохранить/);
  assert.match(file, /Экспорт выделения/);
  assert.doesNotMatch(file, /Новый дизайн|Открыть|Новая вкладка/);
  assert.doesNotMatch(await menuItems("Вид"), /чат AI|Тема|Язык/);
  await s.page.keyboard.press("Control+Comma");
  const sections = await frame
    .locator("[data-test-id^=settings-section-]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-test-id")));
  assert.deepEqual(sections, [
    "settings-section-general",
    "settings-section-editor",
    "settings-section-fonts",
  ]);
  await s.page.keyboard.press("Escape");
  await s.page.waitForTimeout(300);
}

s.run("DESIGN", async () => {
  await s.launch();
  const page = s.page;
  await page.getByText("Здесь будут ваши макеты").waitFor();

  // 1. Create → the editor opens the blank document.
  let doc = await s.createDesign("Экран входа");
  const blankHash = doc.fileHash;
  await s.shot("1-editor.png");
  await editorLooksLikeOrbit();

  // 2. Drawing autosaves shortly after the edit.
  await s.drawRectangle();
  doc = await s.hashChanges(doc.id, doc.fileHash);
  await page.getByText("Все изменения сохранены").waitFor({ timeout: 10000 });
  await s.shot("2-drawn.png");

  // 3. An edit followed at once by leaving the section is still kept, and
  // coming back shows the design that was open.
  await s.drawRectangle(60);
  await page.getByRole("button", { name: "Задачи", exact: true }).click();
  doc = await s.hashChanges(doc.id, doc.fileHash, 5000);
  await page.getByRole("button", { name: "Дизайн", exact: true }).click();
  await s.editorReady();
  await s.backToList();

  // The card shows the picture the editor saved into the .fig.
  await page.waitForFunction(() => {
    const img = document.querySelector(".design-card-cover img");
    return img instanceof HTMLImageElement && img.naturalWidth > 0;
  });

  // 4. After a restart the design opens with its last saved file.
  await s.app.close();
  await s.launch();
  await s.page.locator(".design-card").first().waitFor();
  assert.equal((await s.doc(doc.id)).fileHash, doc.fileHash);
  await s.card("Экран входа").click();
  await s.editorReady();
  await s.shot("3-reopened.png");

  // 5. History: the blank file was kept on the first save; restore it.
  await s.page.getByRole("button", { name: "История", exact: true }).click();
  const restore = s.page
    .locator(".design-history")
    .getByRole("button", { name: /^Вернуть версию/ });
  await restore.first().waitFor();
  await s.shot("5-history.png");
  await restore.last().click();
  await s.page.waitForFunction(
    async ([id, hash]) =>
      (await window.design.load()).documents.find((d) => d.id === id)
        ?.fileHash === hash,
    [doc.id, blankHash],
  );
  await s.editorReady();
  const history = await s.page.evaluate(
    (id) => window.design.versions(id),
    doc.id,
  );
  assert.ok(history.some((v) => v.fileHash === doc.fileHash));
  await s.backToList();
  await s.shot("4-list.png");
});
