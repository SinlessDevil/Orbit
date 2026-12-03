// Tasks steps of the Electron view scenarios (tasks-view-test,
// tasks-view-keyboard-test) on top of the shared harness (app.cjs): a seeded
// board, real pointer drags, and one injected command failure.
const { expect } = require("playwright/test");
const assert = require("node:assert/strict");
const app = require("./app.cjs");

function createSession(name) {
  const s = app.createSession(name);
  const launch = s.launch;
  /** Opens the app on a board "View tests" with Alpha, Beta and Gamma. */
  s.launch = async () => {
    await launch({ welcome: false });
    const page = s.page;
    page.setDefaultTimeout(10000);
    await page.setViewportSize({ width: 1400, height: 860 });
    await page.waitForSelector(".welcome-start");
    await page.evaluate(async () => {
      let state = await window.workspace.mutate("board.create", {
        title: "View tests",
      });
      const list = state.lists[0];
      for (const title of ["Alpha", "Beta", "Gamma"])
        state = await window.workspace.mutate("card.create", {
          listId: list.id,
          title,
        });
      await window.workspace.mutate("settings.update", { showWelcome: false });
    });
    await page.reload();
    await page.locator(".board-canvas").waitFor();
  };
  s.state = () => s.page.evaluate(() => window.workspace.load());
  // dnd-kit swallows clicks for 50 ms after a drop or cancel (so releasing the
  // mouse does not open a card). Users never click that fast; tests wait it out.
  s.settleDrag = async () => {
    await s.page.locator('.board-canvas[aria-busy="false"]').waitFor();
    await s.page.waitForTimeout(120);
  };
  s.drag = async (source, target, cancel = false) => {
    const page = s.page;
    const a = await source.boundingBox(),
      b = await target.boundingBox();
    assert(a && b);
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2, {
      steps: 4,
    });
    await expect(page.locator(".drag-preview")).toBeVisible();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 20 });
    if (cancel) await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(page.locator(".drag-preview")).toHaveCount(0);
    await s.settleDrag();
  };
  /** The next `op` command fails once (after `delay` ms) at the test's main
   *  process boundary; production code is untouched. */
  s.failOnce = (op, message, delay = 0) =>
    s.app.evaluate(
      ({ ipcMain }, [op, message, delay]) => {
        const original = ipcMain._invokeHandlers.get("workspace:mutate");
        ipcMain._invokeHandlers.set(
          "workspace:mutate",
          async (event, name, payload) => {
            if (name === op) {
              ipcMain._invokeHandlers.set("workspace:mutate", original);
              await new Promise((resolve) => setTimeout(resolve, delay));
              throw new Error(message);
            }
            return original(event, name, payload);
          },
        );
      },
      [op, message, delay],
    );
  return s;
}

module.exports = { createSession, expect, root: app.root };
