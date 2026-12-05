module.exports = {
  packagerConfig: {
    asar: true,
    icon: "assets/app.ico",
    executableName: "Orbit",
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
  makers: [{ name: "@electron-forge/maker-zip", platforms: ["win32"] }],
};
