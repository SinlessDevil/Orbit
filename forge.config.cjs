const fs = require("node:fs");
const path = require("node:path");
const { version } = require("./package.json");

module.exports = {
  packagerConfig: {
    asar: true,
    icon: "assets/app.ico",
    executableName: "Orbit",
    // resources/app.ico: the icon the installed app puts in "Installed apps".
    extraResource: ["assets/app.ico"],
    appBundleId: "local.myworkspace.desktop",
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
  },
  makers: [
    { name: "@electron-forge/maker-zip", platforms: ["win32"] },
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
