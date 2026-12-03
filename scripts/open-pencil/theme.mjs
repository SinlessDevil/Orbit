// Orbit look: the dark theme's colors and the mint accent come from the app's
// tokens (src/renderer/styles/00-tokens.css), and the interface language from
// the embedding page (?lang=ru|en).
import fs from "node:fs";
import path from "node:path";
import { IMPORT } from "./edit.mjs";

const TOKENS = path.resolve(
  import.meta.dirname,
  "../../src/renderer/styles/00-tokens.css",
);

/** OpenPencil theme variable → Orbit token (and whether it wants rgb()). */
const THEME = [
  ["--color-panel", "gray-04"],
  ["--color-panel-secondary", "gray-03"],
  ["--color-panel-field", "gray-05"],
  ["--color-panel-field-hover", "gray-06"],
  ["--color-canvas", "gray-02"],
  ["--color-border", "gray-06"],
  ["--color-hover", "gray-05"],
  ["--color-surface", "gray-16"],
  ["--color-muted", "gray-13"],
  ["--color-input", "gray-03"],
  ["--color-success", "green-12"],
  ["--color-error", "red-04"],
  ["--color-checkerboard", "gray-06"],
  ["--color-checkerboard-muted", "gray-07"],
  ["--color-ruler-bg", "gray-03", "rgb"],
  ["--color-ruler-tick", "gray-09", "rgb"],
  ["--color-ruler-text", "gray-12", "rgb"],
];
/** The accent: selection on the canvas, focus and buttons. */
export const ACCENT_TOKEN = "green-12";

/** Hex values of the app's color scale (--gray-03: #121722 → "gray-03"). */
export function readTokens(file = TOKENS) {
  const tokens = new Map();
  for (const m of fs
    .readFileSync(file, "utf8")
    .matchAll(/--([a-z-]+-\d\d):\s*(#[0-9a-f]{6})\s*;/gi))
    tokens.set(m[1], m[2].toLowerCase());
  return tokens;
}

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`;
}

export function orbitThemeCss(tokens = readTokens()) {
  const lines = THEME.map(([name, token, format]) => {
    const hex = tokens.get(token);
    if (!hex) throw new Error("00-tokens.css has no --" + token);
    return `  ${name}: ${format === "rgb" ? rgb(hex) : hex}; /* ${token} */`;
  });
  return (
    "/* MyWorkspace: Orbit colors for the dark theme (token names from the app). */\n" +
    "html[data-theme='dark'] {\n" +
    lines.join("\n") +
    "\n}\n"
  );
}

export function applyTheme(ed) {
  const tokens = readTokens(),
    accent = tokens.get(ACCENT_TOKEN).toUpperCase();

  ed.change("Orbit colors");
  ed.write("src/myworkspace-theme.css", orbitThemeCss(tokens));
  ed.edit("src/app.css", [
    [
      "@import '../packages/theme/src/tokens.css';\n",
      "@import '../packages/theme/src/tokens.css';\n@import './myworkspace-theme.css';\n",
    ],
  ]);

  ed.change("mint accent");
  ed.edit("src/app/shell/accent/palette.ts", [
    [
      "import type { AccentPreference, AccentPreset } from './schema'\n",
      "import type { AccentPreference, AccentPreset } from './schema'\n" +
        IMPORT,
    ],
    [
      "export const DEFAULT_ACCENT: Readonly<AccentPreference> = { kind: 'preset', preset: 'blue' }",
      "export const DEFAULT_ACCENT: Readonly<AccentPreference> = IS_MYWORKSPACE\n" +
        `  ? { kind: 'custom', color: '${accent}' }\n` +
        "  : { kind: 'preset', preset: 'blue' }",
    ],
  ]);
  // An accent stored by an earlier build must not win.
  ed.edit("src/app/shell/accent/index.ts", [
    [
      "import { accentBaseColor, deriveAccentPalette, type AccentTheme } from './palette'\n",
      "import { accentBaseColor, deriveAccentPalette, DEFAULT_ACCENT, type AccentTheme } from './palette'\n" +
        IMPORT,
    ],
    [
      "  get: () => appPreferences.value.appearance.accent,",
      "  get: () => (IS_MYWORKSPACE ? DEFAULT_ACCENT : appPreferences.value.appearance.accent),",
    ],
  ]);

  ed.change("language from the app");
  ed.edit("packages/vue/src/i18n/locale.ts", [
    [
      "if (saved && AVAILABLE_LOCALES.includes(saved)) {\n  localeSetting.set(saved)\n}",
      "if (saved && AVAILABLE_LOCALES.includes(saved)) {\n  localeSetting.set(saved)\n}\n\n" +
        "// MyWorkspace: the embedding app passes its interface language as ?lang=.\n" +
        "const given =\n" +
        "  typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('lang')\n" +
        "if (given && AVAILABLE_LOCALES.includes(given as Locale)) {\n" +
        "  localeSetting.set(given as Locale)\n}",
    ],
  ]);
}
