// Where electron-forge package puts the app for this computer: the folder
// out/Orbit-<platform>-<arch> and the executable inside it (Orbit.exe on
// Windows, Orbit.app/Contents/MacOS/Orbit on macOS).
const path = require("node:path");

function packagedApp(outDir) {
  const dir = path.join(outDir, `Orbit-${process.platform}-${process.arch}`);
  const exe =
    process.platform === "darwin"
      ? path.join(dir, "Orbit.app", "Contents", "MacOS", "Orbit")
      : path.join(dir, "Orbit.exe");
  return { dir, exe };
}

module.exports = { packagedApp };
