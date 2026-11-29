module.exports = {
  packagerConfig: {
    asar: true,
    icon: "assets/app.ico",
    executableName: "MyWorkspace",
    appBundleId: "local.myworkspace.desktop",
    win32metadata: {
      CompanyName: "MyWorkspace",
      FileDescription: "Моё рабочее место",
      ProductName: "MyWorkspace",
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
  makers: [{ name: "@electron-forge/maker-zip", platforms: ["win32"] }],
};
