// Step 0 spike (not part of the app): opens our app with isolated data, puts
// the bundled OpenPencil web app into a frame on room-design://, talks to it
// with the embed protocol (connect, open demo.fig, save), measures memory and
// takes screenshots. Run from the repo root: node work/design-spike.cjs
const { _electron: electron } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, ".."),
  dataDir = path.join(root, "work", "design-spike-data-" + Date.now()),
  out = path.join(root, "work", "screens", "design-spike"),
  editorDir = path.join(root, "work", "op", "dist");
fs.mkdirSync(out, { recursive: true });
const shot = (page, name) =>
  page.screenshot({ path: path.join(out, name + ".png") });

(async () => {
  const app = await electron.launch({
    executablePath: require("electron"),
    args: [root],
    cwd: root,
    env: {
      ...process.env,
      MYWORKSPACE_DATA_DIR: dataDir,
      MYWORKSPACE_DESIGN_EDITOR_DIR: editorDir,
    },
  });
  const page = await app.firstWindow();
  const console_ = [];
  page.on("console", (m) => console_.push(m.type() + ": " + m.text()));
  app.on("window", () => {});
  await page.getByRole("button", { name: "Начать", exact: true }).click();
  const started = Date.now();
  // A full-size frame over the shell, as the Design section would show it.
  await page.evaluate(() => {
    const frame = document.createElement("iframe");
    frame.id = "design";
    frame.src =
      "room-design://editor/?embedder=" + encodeURIComponent(location.origin);
    Object.assign(frame.style, {
      position: "fixed",
      left: "272px",
      top: "32px",
      width: "calc(100% - 272px)",
      height: "calc(100% - 32px)",
      border: "0",
      zIndex: 50,
      background: "#111",
    });
    document.body.append(frame);
    // Minimal page side of the embed protocol.
    window.__embed = { events: [], saved: [] };
    const target = () => frame.contentWindow;
    let n = 0;
    const pending = new Map();
    window.addEventListener("message", (e) => {
      if (e.origin !== "room-design://editor" || !e.data?.openpencil) return;
      const m = e.data;
      if (m.event) window.__embed.events.push(m.event);
      if (m.reply && pending.has(m.reply)) {
        pending.get(m.reply)(m);
        pending.delete(m.reply);
      }
      if (m.method === "save") {
        window.__embed.saved.push(m.params.file.size);
        target().postMessage(
          { openpencil: 1, reply: m.id, result: {} },
          "room-design://editor",
        );
      }
    });
    window.__call = (method, params = {}) =>
      new Promise((resolve) => {
        const id = "spike-" + ++n;
        pending.set(id, resolve);
        target().postMessage(
          { openpencil: 1, id, method, params },
          "room-design://editor",
        );
      });
  });
  // Wait until the frame answers connect.
  let connected = null;
  for (let i = 0; i < 60 && !connected; i++) {
    connected = await page.evaluate(() =>
      Promise.race([
        window.__call("connect"),
        new Promise((r) => setTimeout(() => r(null), 500)),
      ]),
    );
  }
  console.log(
    "connect:",
    JSON.stringify(connected),
    Date.now() - started,
    "ms",
  );
  await page.waitForTimeout(2000);
  await shot(page, "1-empty");
  const demo = fs
    .readFileSync(path.join(editorDir, "demo.fig"))
    .toString("base64");
  const opened = await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return window.__call("open", {
      file: new File([bytes], "demo.fig"),
      save: true,
    });
  }, demo);
  console.log("open:", JSON.stringify(opened));
  await page.waitForTimeout(5000);
  await shot(page, "2-demo");
  const frame = page.frameLocator("#design");
  await frame
    .getByRole("button", { name: "Начать работу" })
    .click()
    .catch(() => {});
  await page.waitForTimeout(800);
  // Draw a rectangle on the canvas: R, then drag in the middle of the frame.
  const box = await page.locator("#design").boundingBox();
  const cx = box.x + box.width * 0.55,
    cy = box.y + box.height * 0.5;
  await page.mouse.click(cx, cy);
  await page.keyboard.press("r");
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 160, cy + 110, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  await shot(page, "3-rectangle");
  await page.keyboard.press("Control+s");
  for (let i = 0; i < 20; i++) {
    const saved = await page.evaluate(() => window.__embed.saved.length);
    if (saved) break;
    await page.waitForTimeout(250);
  }
  console.log(
    "saved via Ctrl+S:",
    JSON.stringify(await page.evaluate(() => window.__embed.saved)),
  );
  const exported = await page.evaluate(() => window.__call("export"));
  console.log(
    "export:",
    exported.error ?? "file " + (exported.result?.file?.size ?? "?") + " bytes",
  );
  const metrics = await app.evaluate(({ app }) =>
    app.getAppMetrics().map((m) => ({
      type: m.type,
      mb: Math.round(m.memory.workingSetSize / 1024),
    })),
  );
  console.log("memory MB:", JSON.stringify(metrics));
  console.log(
    "events:",
    JSON.stringify(await page.evaluate(() => window.__embed)),
  );
  console.log(
    "console errors:\n" +
      console_
        .filter((l) => l.startsWith("error"))
        .slice(0, 15)
        .join("\n"),
  );
  await app.close();
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
