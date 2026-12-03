// HTML preview isolation scenario (isolated data directory under work/).
// Attaches a hostile HTML file to a card, opens the preview and checks from
// inside the frame that scripts run but the app, parent and network are unreachable.
const { _electron: electron } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const root = path.resolve(__dirname, "..");
const dataDir = path.join(root, "work", "preview-test-" + Date.now());
require("./helpers/cleanup.cjs").removeOnPass(dataDir);
fs.mkdirSync(dataDir, { recursive: true });
const html = path.join(dataDir, "mockup.html");
fs.writeFileSync(
  html,
  `<!doctype html><html><body><h1 id="title">Mockup</h1><pre id="result">pending</pre>
<img id="remote" src="https://example.com/x.png">
<script>
(async () => {
  const r = { script: true };
  r.workspace = typeof window.workspace;
  r.shell = typeof window.shell;
  r.worlds = typeof window.worlds;
  r.htmlPreview = typeof window.htmlPreview;
  r.require = typeof window.require;
  try { r.parent = String(window.parent.document.title); } catch (e) { r.parent = "blocked"; }
  try { r.storage = String(localStorage.length); } catch (e) { r.storage = "blocked"; }
  try { await fetch("https://example.com/"); r.fetch = "allowed"; } catch (e) { r.fetch = "blocked"; }
  try { await fetch("room://app/index.html"); r.app = "allowed"; } catch (e) { r.app = "blocked"; }
  document.getElementById("result").textContent = JSON.stringify(r);
})();
</script></body></html>`,
);
const image = path.join(dataDir, "picture.png");
fs.writeFileSync(image, require("./fixture.cjs").png());

(async () => {
  let app;
  try {
    app = await electron.launch({
      executablePath: process.env.ROOM_TEST_EXE || require("electron"),
      args: process.env.ROOM_TEST_EXE ? [] : [root],
      cwd: root,
      env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
      timeout: 30000,
    });
    const page = await app.firstWindow({ timeout: 30000 });
    await page.waitForSelector(".welcome-start", { timeout: 20000 });
    await page.getByRole("button", { name: "Начать", exact: true }).click();
    await page.getByRole("button", { name: "Создать первую доску" }).click();
    const d = page.getByRole("dialog", { name: "Новая доска" });
    await d.getByRole("textbox").fill("Превью");
    await d.getByRole("button", { name: "Сохранить", exact: true }).click();
    const todo = page.getByRole("region", { name: "Колонка Нужно сделать" });
    await todo
      .getByRole("button", { name: "Добавить карточку", exact: true })
      .click();
    await todo.locator(".new-card textarea").fill("Макет");
    await todo.locator(".new-card textarea").press("Enter");
    await todo.getByRole("button", { name: "Отменить добавление" }).click();
    await todo
      .getByRole("button", { name: "Открыть карточку Макет", exact: true })
      .click();
    const card = page.getByRole("dialog", {
      name: "Карточка задачи",
      exact: true,
    });
    for (const file of [html, image]) {
      await app.evaluate(({ dialog }, f) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [f],
        });
      }, file);
      await card.getByRole("button", { name: "Вложение", exact: true }).click();
    }
    await page.waitForFunction(
      () => document.querySelectorAll(".attachment").length === 2,
    );
    await card.getByRole("button", { name: "Превью", exact: true }).click();
    const frameElement = page.locator(".html-preview-stage iframe");
    await frameElement.waitFor();
    assert.equal(await frameElement.getAttribute("sandbox"), "allow-scripts");
    let frame;
    for (let i = 0; i < 100 && !frame; i++) {
      frame = page
        .frames()
        .find((f) => f.url().startsWith("room-preview://html/"));
      if (!frame) await page.waitForTimeout(100);
    }
    assert(frame, "preview frame loaded from room-preview://");
    await frame.waitForFunction(
      () => document.getElementById("result").textContent !== "pending",
      null,
      { timeout: 15000 },
    );
    const result = JSON.parse(await frame.locator("#result").textContent());
    assert.deepEqual(result, {
      script: true,
      workspace: "undefined",
      shell: "undefined",
      worlds: "undefined",
      htmlPreview: "undefined",
      require: "undefined",
      parent: "blocked",
      storage: "blocked",
      fetch: "blocked",
      app: "blocked",
    });
    assert.equal(
      await frame.evaluate(
        () => document.getElementById("remote").naturalWidth,
      ),
      0,
      "remote image is not loaded",
    );
    console.log(
      "OK: preview scripts run; app bridges, parent, storage, network and app origin unreachable.",
    );

    // Main serves only blobs attached under an .html name, with the strict CSP.
    const s = await page.evaluate(() => window.workspace.load());
    const htmlHash = s.attachments.find((a) =>
      a.name.endsWith(".html"),
    ).blobHash;
    const imageHash = s.attachments.find((a) =>
      a.name.endsWith(".png"),
    ).blobHash;
    const probe = await app.evaluate(
      async ({ net }, [h, i]) => {
        const ok = await net.fetch("room-preview://html/" + h);
        const other = await net.fetch("room-preview://html/" + i);
        const bad = await net.fetch("room-preview://html/../workspace.sqlite");
        return {
          status: ok.status,
          csp: ok.headers.get("content-security-policy"),
          image: other.status,
          traversal: bad.status,
        };
      },
      [htmlHash, imageHash],
    );
    assert.equal(probe.status, 200);
    assert.match(probe.csp, /default-src 'none'/);
    assert.match(probe.csp, /connect-src 'none'/);
    assert.equal(probe.image, 404);
    assert.equal(probe.traversal, 404);
    console.log(
      "OK: only .html attachments are served, with an offline CSP; other blobs and paths return 404.",
    );

    await page.getByRole("button", { name: "Телефон" }).click();
    assert.equal(
      await frameElement.evaluate((el) => el.getBoundingClientRect().width),
      390,
    );
    await page.screenshot({ path: path.join(root, "work", "preview.png") });
    await page.keyboard.press("Escape");
    await page.locator(".html-preview-layer").waitFor({ state: "detached" });
    assert(await card.isVisible(), "Escape closes only the preview");

    // Real keyboard focus inside the opaque iframe must still close only the
    // preview. Its own script cannot swallow the application's Escape shortcut.
    await card.getByRole("button", { name: "Превью", exact: true }).click();
    const focusedPreview = page.frameLocator(".html-preview-stage iframe");
    await focusedPreview.locator("#title").click();
    const focusedFrame = page
      .frames()
      .find((f) => f.url().startsWith("room-preview://html/"));
    await focusedFrame.evaluate(() =>
      window.addEventListener(
        "keydown",
        (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
        },
        true,
      ),
    );
    // CDP's Input.dispatchKeyEvent bypasses Electron's before-input-event.
    // Send native WebContents input to exercise the actual desktop shortcut.
    assert(
      await app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0];
        win.focus();
        const contents = win.webContents;
        const inPreview = contents.focusedFrame?.url.startsWith(
          "room-preview://html/",
        );
        contents.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
        contents.sendInputEvent({ type: "keyUp", keyCode: "Escape" });
        return inPreview;
      }),
      "keyboard focus is inside the preview iframe",
    );
    await page.locator(".html-preview-layer").waitFor({ state: "detached" });
    assert(await card.isVisible(), "iframe Escape leaves the card open");
    await card.getByRole("button", { name: "Превью", exact: true }).click();
    await page
      .getByRole("button", { name: "Закрыть превью", exact: true })
      .click();
    assert(await card.isVisible(), "reopened preview closes normally");
    console.log(
      "OK: Escape closes preview with toolbar or hostile iframe focus; card remains open.",
    );
    console.log("PREVIEW TESTS PASSED. Test data:", dataDir);
  } finally {
    if (app) await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
