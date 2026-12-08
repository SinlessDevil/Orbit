import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  // Hidden source maps stay in dist/ (not shipped, see forge.config.cjs) to
  // read the minified stacks of page errors in data/runtime/app.log.
  build: { outDir: "dist", emptyOutDir: true, sourcemap: "hidden" },
  server: { host: "127.0.0.1" },
});
