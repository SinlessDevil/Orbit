// Page errors reach data/runtime/app.log: an uncaught error and a rejected
// promise of the page are written with their stack, and the report channel
// accepts only its own fields. Isolated data under work/.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSession } = require("./helpers/app.cjs");

const s = createSession("error-log-test");
const logFile = path.join(s.dataDir, "runtime", "app.log");
const logText = () =>
  fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf8") : "";

async function waitForLog(text) {
  for (let i = 0; i < 50 && !logText().includes(text); i++)
    await new Promise((resolve) => setTimeout(resolve, 100));
  assert(logText().includes(text), "app.log has " + text + ":\n" + logText());
}

s.run("ERROR LOG (page errors in app.log)", async () => {
  await s.launch();
  const { page } = s;
  await page.locator(".sidebar").waitFor();
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error("probe uncaught error");
    });
    void Promise.reject(new Error("probe rejected promise"));
  });
  await waitForLog("probe uncaught error");
  await waitForLog("probe rejected promise");
  const entry = logText()
    .split("\n")
    .find((line) => line.includes("probe uncaught error"));
  const json = JSON.parse(entry.slice(entry.indexOf(" ") + 1));
  assert.equal(json.event, "page-error");
  assert.match(json.stack, /probe uncaught error/);
  console.log("PASS: uncaught errors and rejected promises are logged");

  const refused = await page.evaluate(() =>
    window.shell.reportError({ message: "x", path: "C:/" }).then(
      () => "accepted",
      () => "refused",
    ),
  );
  assert.equal(refused, "refused");
  assert(
    !logText().includes('"message":"x"'),
    "the refused report is not logged",
  );
  console.log("PASS: the report channel refuses unknown fields");
  // The probes were deliberate; the harness must not count them as failures.
  s.errors.length = 0;
});
