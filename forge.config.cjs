const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { version } = require("./package.json");

module.exports = {
  packagerConfig: {
    asar: true,
    // No extension: app.ico on Windows, app.icns on macOS
    // (both built by scripts/make-icon.py).
    icon: "assets/app",
    executableName: "Orbit",
    // resources/app.ico: the icon the installed app puts in "Installed apps".
    extraResource: ["assets/app.ico"],
    appBundleId: "local.myworkspace.desktop",
    appCategoryType: "public.app-category.productivity",
    win32metadata: {
      CompanyName: "Orbit",
      FileDescription: "Orbit",
      ProductName: "Orbit",
    },
    ignore: [
      /\.lnk$/,
      /^\/\.room-home$/,
      /^\/src($|\/)/,
      /^\/scripts($|\/)/,
      /^\/tests($|\/)/,
      /^\/data($|\/)/,
      /^\/work($|\/)/,
      /^\/\.cache($|\/)/,
      /^\/\.git($|\/)/,
      /^\/out($|\/)/,
      /^\/node_modules($|\/)/,
      /^\/\.npmrc$/,
    ],
  },
  hooks: {
    // The Design section needs the bundled editor; never ship without it.
    prePackage: async () => {
      if (!fs.existsSync(path.join(__dirname, "design-editor", "BUILD.json")))
        throw new Error(
          "design-editor/ is missing: run npm run build:design-editor first",
        );
    },
    // macOS: an ad-hoc signature (no Apple Developer certificate). Apple
    // Silicon runs no app without a valid signature, and packaging (rename,
    // Info.plist) breaks Electron's own one. The first launch of a downloaded
    // copy still needs "Open Anyway" in System Settings > Privacy & Security.
    postPackage: async (_config, result) => {
      if (result.platform !== "darwin") return;
      for (const dir of result.outputPaths) {
        const app = path.join(dir, "Orbit.app");
        execFileSync("codesign", ["--force", "--deep", "--sign", "-", app], {
          stdio: "inherit",
        });
        execFileSync("codesign", ["--verify", "--deep", "--strict", app], {
          stdio: "inherit",
        });
      }
    },
  },
  makers: [
    { name: "@electron-forge/maker-zip", platforms: ["win32", "darwin"] },
    {
      // macOS disk image Orbit-<version>-arm64.dmg (volume "Orbit"): drag
      // Orbit into Applications. Not notarized (see postPackage); data goes
      // to ~/Library/Application Support/MyWorkspace/data.
      name: "@electron-forge/maker-dmg",
      platforms: ["darwin"],
      config: {
        icon: path.join(__dirname, "assets", "app.icns"),
        format: "ULFO",
      },
    },
    {
      // Per-user installer (Squirrel.Windows): %LOCALAPPDATA%\Orbit, Start
      // menu and desktop shortcuts, uninstall from "Installed apps". The
      // shortcuts are made by the app itself (src/app/main/installerEvents.ts).
      name: "@electron-forge/maker-squirrel",
      platforms: ["win32"],
      config: {
        name: "Orbit",
        title: "Orbit",
        authors: "Orbit",
        description: "Orbit: local tasks, notes, worlds and designs",
        exe: "Orbit.exe",
        setupExe: `Orbit-${version}-Setup.exe`,
        setupIcon: path.join(__dirname, "assets", "app.ico"),
        noMsi: true,
      },
    },
  ],
};
