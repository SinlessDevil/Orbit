export const planetColors = {
  violet: "#b49bff",
  blue: "#87caff",
  mint: "#8bdfbc",
  amber: "#ffd49a",
  rose: "#ee9fc4",
};
/** Scene colors for the 3D space (WebGL materials cannot read CSS tokens). */
export const spaceColors = {
  background: "#05040c",
  nebulae: ["#8a1fa8", "#3b2bb8", "#0f7f95", "#b3267a", "#2541a8"],
  stars: ["#c8d4ff", "#ffe3f3", "#a9f0ff"],
  /** Baked nebula sky (SpaceNebula): base, cloud colors, galactic band. */
  sky: {
    base: "#03040b",
    violet: "#5b2fd6",
    magenta: "#8d1f9e",
    teal: "#0f6f86",
    blue: "#22379c",
    band: "#b9a6ff",
  },
  dust: "#9fb3ff",
  asteroid: "#3a3440",
  meteor: "#e8f1ff",
};
