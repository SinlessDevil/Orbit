const { _electron: electron } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, ".."),
  dataDir = path.join(root, "work", "io-test-" + Date.now());
require("./helpers/cleanup.cjs").removeOnPass(dataDir);
fs.mkdirSync(dataDir, { recursive: true });
const fixture = path.join(dataDir, "dropped-reference.png"),
  image = require("./fixture.cjs").png();
fs.writeFileSync(fixture, image);
(async () => {
  let app,
    saved = false;
  try {
    app = await electron.launch({
      executablePath: require("electron"),
      args: [root],
      cwd: root,
      env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
    });
    const page = await app.firstWindow();
    await page.waitForSelector(".welcome-start");
    const cardId = await page.evaluate(async () => {
      let s = await window.workspace.mutate("board.create", {
        title: "Проверка вложений",
      });
      s = await window.workspace.mutate("card.create", {
        listId: s.lists[0].id,
        title: "Изображения",
      });
      return s.cards[0].id;
    });
    await page.reload();
    await page.getByRole("button", { name: "Начать", exact: true }).click();
    await page
      .getByRole("button", {
        name: "Открыть карточку Изображения",
        exact: true,
      })
      .click();
    await app.evaluate(async ({ clipboard, ClipboardItem }, bytes) => {
      const original = await clipboard.read();
      globalThis.__previousClipboard = [];
      for (const item of original) {
        const content = {};
        for (const t of item.types) content[t] = await item.getType(t);
        // Items with no data types cannot be rebuilt; nothing to restore.
        if (item.types.length)
          globalThis.__previousClipboard.push(new ClipboardItem(content));
      }
      await clipboard.write([
        new ClipboardItem({
          "image/png": new Blob([new Uint8Array(bytes)], { type: "image/png" }),
        }),
      ]);
    }, Array.from(image));
    saved = true;
    await page
      .getByRole("button", { name: "Вставить картинку", exact: true })
      .click();
    await page.locator(".attachment-preview img").waitFor();
    assert.equal(
      (await page.evaluate(() => window.workspace.load())).attachments.length,
      1,
    );
    await app.evaluate(async ({ clipboard }) => {
      await clipboard.write(globalThis.__previousClipboard);
      delete globalThis.__previousClipboard;
    });
    saved = false;
    await page.evaluate(() => {
      const input = document.createElement("input");
      input.id = "test-native-file";
      input.type = "file";
      input.style.display = "none";
      document.body.append(input);
    });
    await page.locator("#test-native-file").setInputFiles(fixture);
    await page.evaluate(() => {
      const input = document.getElementById("test-native-file"),
        dt = new DataTransfer();
      dt.items.add(input.files[0]);
      document.querySelector(".card-dialog").dispatchEvent(
        new DragEvent("drop", {
          bubbles: true,
          cancelable: true,
          dataTransfer: dt,
        }),
      );
      input.remove();
    });
    await page.waitForFunction(() =>
      window.workspace.load().then((s) => s.attachments.length >= 1),
    );
    await page.getByText("Сохранено на компьютере", { exact: true }).waitFor();
    const result = await page.evaluate(() => window.workspace.load());
    assert(result.attachments.some((a) => a.name === "dropped-reference.png"));
    assert(result.attachments.every((a) => a.cardId === cardId));
    assert(result.attachments.every((a) => a.hasPreview));
    console.log(
      "OK: native clipboard image paste and native File drag/drop; previous clipboard restored.",
    );
  } finally {
    if (app) {
      if (saved)
        await app
          .evaluate(async ({ clipboard }) => {
            await clipboard.write(globalThis.__previousClipboard);
            delete globalThis.__previousClipboard;
          })
          .catch(() => {});
      await app.close();
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
