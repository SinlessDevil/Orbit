const { _electron: electron, expect } = require("playwright/test");
const { select } = require("./helpers/select.cjs");
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(__dirname, ".."),
  dataDir = path.join(root, "work", "language-test-" + Date.now());
require("./helpers/cleanup.cjs").removeOnPass(dataDir);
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
    const language = page.getByRole("combobox", {
      name: "Язык интерфейса",
      exact: true,
    });
    await language.focus();
    await language.press("ArrowDown");
    await expect(language).toHaveAttribute("aria-expanded", "true");
    await language.press("End");
    const normalSize = await page.evaluate(() => ({
      width: innerWidth,
      height: innerHeight,
    }));
    await page.setViewportSize({ width: 760, height: 620 });
    const popup = page.getByRole("listbox");
    await expect
      .poll(
        async () => {
          const bounds = await popup.boundingBox();
          return (
            bounds &&
            bounds.x >= 0 &&
            bounds.y >= 0 &&
            bounds.x + bounds.width <= 760 &&
            bounds.y + bounds.height <= 620
          );
        },
        { message: "language list repositions inside a resized window" },
      )
      .toBe(true);
    await page.setViewportSize(normalSize);
    await language.press("Escape");
    await expect(language).toBeFocused();
    assert.equal(
      (await page.evaluate(() => window.workspace.load())).settings.language,
      "ru",
    );
    await language.press("Enter");
    await language.press("ArrowDown");
    await page.screenshot({
      path: path.join(root, "work", "language-welcome-list.png"),
    });
    await language.press("Enter");
    await page
      .getByText("Gather your thoughts. Get organized. Get things done.", {
        exact: true,
      })
      .waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    await app.evaluate(({ ipcMain }) => {
      const original = ipcMain._invokeHandlers.get("workspace:mutate");
      ipcMain._invokeHandlers.set(
        "workspace:mutate",
        async (event, op, ...args) => {
          if (op === "settings.update") {
            ipcMain._invokeHandlers.set("workspace:mutate", original);
            await new Promise((resolve) => {
              globalThis.__releaseLanguage = resolve;
            });
            throw new Error("Test language failure");
          }
          return original(event, op, ...args);
        },
      );
    });
    await select(page, "Interface language", "Русский");
    const pendingLanguage = page.getByRole("combobox", {
      name: "Interface language",
      exact: true,
    });
    await expect(pendingLanguage).toHaveAttribute("aria-busy", "true");
    await expect(pendingLanguage).toHaveText("Русский");
    assert.equal(
      (await page.evaluate(() => window.workspace.load())).settings.language,
      "en",
    );
    await app.evaluate(() => globalThis.__releaseLanguage());
    await expect(page.locator(".toast")).toContainText("Test language failure");
    await expect(pendingLanguage).toHaveAttribute("aria-busy", "false");
    await expect(pendingLanguage).toHaveText("English");
    await pendingLanguage.press("Home");
    await pendingLanguage.press(" ");
    await page
      .getByText("Собрать мысли. Навести порядок. Довести до конца.", {
        exact: true,
      })
      .waitFor();
    await language.press("e");
    await language.press("Enter");
    await page
      .getByText("Gather your thoughts. Get organized. Get things done.", {
        exact: true,
      })
      .waitFor();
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
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const settings = page.getByRole("dialog", {
      name: "Settings",
      exact: true,
    });
    await settings.getByText("Main data", { exact: true }).waitFor();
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
    const settingsLanguage = settings.getByRole("combobox", {
      name: "Interface language",
      exact: true,
    });
    await settingsLanguage.click();
    await page.screenshot({
      path: path.join(root, "work", "language-settings-list.png"),
    });
    await settingsLanguage.press("Home");
    await settingsLanguage.press("Escape");
    await expect(settings).toBeVisible();
    await expect(settingsLanguage).toBeFocused();
    await settingsLanguage.click();
    await settings
      .getByRole("heading", { name: "Startup", exact: true })
      .click();
    await expect(settingsLanguage).toHaveAttribute("aria-expanded", "false");
    await select(page, "Interface language", "Русский");
    await page.getByRole("dialog", { name: "Настройки" }).waitFor();
    await select(page, "Язык интерфейса", "English");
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
      .getByText("Gather your thoughts. Get organized. Get things done.", {
        exact: true,
      })
      .waitFor();
    assert.equal(
      await page
        .getByRole("combobox", { name: "Interface language" })
        .innerText(),
      "English",
    );
    const persisted = page.getByRole("combobox", {
      name: "Interface language",
      exact: true,
    });
    await persisted.press("Home");
    await persisted.press("Tab");
    await page
      .getByText("Собрать мысли. Навести порядок. Довести до конца.", {
        exact: true,
      })
      .waitFor();
    assert.equal(
      (await page.evaluate(() => window.workspace.load())).cards[0].title,
      "Русская заметка",
    );
    assert.deepEqual(errors, []);
    console.log(
      "OK: RU/EN welcome/settings, listbox keyboard/mouse/Escape/Tab/typeahead, viewport bounds, failed-save feedback/retry, English content/dialogs and persistence.",
    );
  } finally {
    if (app) await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
