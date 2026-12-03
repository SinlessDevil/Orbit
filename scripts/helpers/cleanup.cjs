// Test runs clean up after themselves: a passed run removes its folders under
// work/ when the process exits; a failed run keeps them (data, failure
// screenshot) to look into. MYWORKSPACE_KEEP_TEST_DATA=1 keeps them always.
const fs = require("node:fs");
const path = require("node:path");

const work = path.resolve(__dirname, "..", "..", "work");
const keepAlways = () => process.env.MYWORKSPACE_KEEP_TEST_DATA === "1";

/** Removes these folders at exit if the run passed. Only paths inside work/. */
function removeOnPass(...dirs) {
  for (const dir of dirs) {
    const full = path.resolve(dir);
    if (!full.startsWith(work + path.sep))
      throw new Error("Not a test folder under work/: " + full);
  }
  process.on("exit", (code) => {
    if (code !== 0 || keepAlways()) return;
    for (const dir of dirs)
      try {
        // The app may still be letting go of its files on Windows.
        fs.rmSync(dir, {
          recursive: true,
          force: true,
          maxRetries: 10,
          retryDelay: 200,
        });
      } catch (e) {
        console.warn("Could not remove " + dir + ": " + e.message);
      }
  });
}

module.exports = { removeOnPass, keepAlways };
