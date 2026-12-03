// The demo profile for a look by hand: a fresh work/demo-profile with every
// section's demo content and links (helpers/demo.cjs, the same profile the
// suite test checks). With --open the app starts on it afterwards, detached;
// the real data folder is never touched. Design needs npm run build:design-editor.
//   node scripts/demo-profile.cjs [--open]
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { createSession, root } = require("./helpers/app.cjs");
const { seedDemo, demoCounts } = require("./helpers/demo.cjs");

const dataDir = path.join(root, "work", "demo-profile");
fs.rmSync(dataDir, { recursive: true, force: true });
const s = createSession("demo-profile", { dataDir });

s.run("DEMO PROFILE", async () => {
  await s.launch({ welcome: false });
  await seedDemo(s);
  console.log(await demoCounts(s.page));
  await s.close();
  if (!process.argv.includes("--open")) {
    console.log("Open it: node scripts/demo-profile.cjs --open");
    return;
  }
  spawn(require("electron"), [root], {
    cwd: root,
    detached: true,
    stdio: "ignore",
    env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
  }).unref();
  console.log("The app is starting on", dataDir);
});
