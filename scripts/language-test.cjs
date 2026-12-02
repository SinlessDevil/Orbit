const { _electron: electron } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(__dirname, ".."),
  dataDir = path.join(root, "work", "language-test-" + Date.now());
const launch = () =>
  electron.launch({
    executablePath: process.env.ROOM_TEST_EXE || require("electron"),
    args: process.env.ROOM_TEST_EXE ? [] : [root],
    cwd: root,
    env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
  });
(async () => {
  let app;
  try {
    app = await launch();
    let page = await app.firstWindow();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.waitForSelector(".welcome-start");
    await page
      .getByRole("combobox", { name: "Язык интерфейса" })
      .selectOption("en");
    await page
      .getByRole("heading", { name: "My Workspace", exact: true })
      .waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    await page
      .getByRole("button", { name: "Get started", exact: true })
      .click();
    await page.getByRole("button", { name: "Create your first board" }).click();
    const create = page.getByRole("dialog", { name: "New board", exact: true });
    await create.getByRole("textbox").fill("Моя доска");
    await create.getByRole("button", { name: "Save", exact: true }).click();
    await page
      .getByRole("region", { name: "List To do", exact: true })
      .waitFor();
    const list = page.getByRole("region", { name: "List To do", exact: true });
    await list.getByRole("button", { name: "Add card", exact: true }).click();
    await list.getByRole("textbox").fill("Русская заметка");
    await list.getByRole("textbox").press("Enter");
    await list.getByRole("button", { name: "Cancel adding" }).click();
    await page
      .getByRole("button", { name: "Open card: Русская заметка", exact: true })
      .click();
    let card = page.getByRole("dialog", { name: "Task card", exact: true });
    await card
      .getByRole("textbox", { name: "Task description" })
      .fill("Пользовательский текст остаётся моим.");
    await card.getByRole("button", { name: "Checklist", exact: true }).click();
    const check = page.getByRole("dialog", { name: "New checklist" });
    assert.equal(await check.getByRole("textbox").inputValue(), "Checklist");
    await check.getByRole("button", { name: "Save", exact: true }).click();
    await card.getByText("Card created", { exact: true }).waitFor();
    await card
      .getByText("Added checklist “Checklist”", { exact: true })
      .waitFor();
    assert.equal(
      await card.getByText("Card created", { exact: true }).count(),
      1,
    );
    assert.equal(
      await card
        .getByText("Added checklist “Checklist”", { exact: true })
        .count(),
      1,
    );
    await page.screenshot({
      path: path.join(root, "work", "english-card.png"),
    });
    await card.getByRole("button", { name: "Close card", exact: true }).click();
    await page
      .getByRole("button", { name: "Settings and storage", exact: true })
      .click();
    const settings = page.getByRole("dialog", {
      name: "Settings and storage",
      exact: true,
    });
    await settings.getByText("Original attachments", { exact: true }).waitFor();
    await app.evaluate(({ dialog }) => {
      globalThis.__dialogTitles = [];
      dialog.showSaveDialog = async (_win, opts) => {
        globalThis.__dialogTitles.push(opts.title);
        return { canceled: true };
      };
      dialog.showOpenDialog = async (_win, opts) => {
        globalThis.__dialogTitles.push(opts.title);
        return { canceled: true, filePaths: [] };
      };
    });
    await settings
      .getByRole("button", { name: "Save backup", exact: true })
      .click();
    await settings
      .getByRole("button", { name: "Restore", exact: true })
      .click();
    const titles = await app.evaluate(() => globalThis.__dialogTitles);
    assert.deepEqual(titles, ["Save backup", "Restore from backup"]);
    await settings
      .getByRole("combobox", { name: "Interface language" })
      .selectOption("ru");
    await page.getByRole("dialog", { name: "Настройки и хранилище" }).waitFor();
    await page
      .getByRole("combobox", { name: "Язык интерфейса" })
      .selectOption("en");
    await settings
      .getByRole("button", { name: "Close window", exact: true })
      .click();
    await settings.waitFor({ state: "hidden" });
    const s = await page.evaluate(() => window.workspace.load());
    assert.equal(s.boards[0].title, "Моя доска");
    assert(
      s.cards[0].description.includes("Пользовательский текст остаётся моим."),
    );
    assert.equal(s.settings.language, "en");
    const body = await page.locator("body").innerText();
    assert(
      !/[а-яё]/i.test(
        body.replaceAll("Моя доска", "").replaceAll("Русская заметка", ""),
      ),
      "Untranslated UI text: " + body,
    );
    await page.screenshot({
      path: path.join(root, "work", "english-board.png"),
    });
    await app.close();
    app = null;
    app = await launch();
    page = await app.firstWindow();
    await page
      .getByRole("heading", { name: "My Workspace", exact: true })
      .waitFor();
    assert.equal(
      await page
        .getByRole("combobox", { name: "Interface language" })
        .inputValue(),
      "en",
    );
    await page
      .getByRole("combobox", { name: "Interface language" })
      .selectOption("ru");
    await page
      .getByRole("heading", { name: "Моё рабочее место", exact: true })
      .waitFor();
    assert.equal(
      (await page.evaluate(() => window.workspace.load())).cards[0].title,
      "Русская заметка",
    );
    assert.deepEqual(errors, []);
    console.log(
      "OK: RU/EN welcome and settings, English cards, editor, default lists, events, native dialog titles, locale persistence and preservation of user content.",
    );
  } finally {
    if (app) await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
