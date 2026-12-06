// Draws the macOS disk image background (assets/dmg/background.png and
// background@2x.png for Retina) in the Orbit style: a title, an arrow from
// Orbit to Applications and how to open it the first time. The icons are
// placed over it by scripts/make-dmg.cjs at the LAYOUT positions below, so
// both read them from here. Run after changing the layout:
//   node scripts/dmg-background.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

/** Finder window content size and icon centers, in points. */
const LAYOUT = {
  width: 660,
  height: 440,
  iconSize: 128,
  app: { x: 170, y: 196 },
  applications: { x: 490, y: 196 },
};

const root = path.resolve(__dirname, "..");
const font = (name) =>
  "file://" +
  path.join(root, "node_modules/@fontsource-variable/inter/files", name);

function html() {
  const { width, height, app, applications } = LAYOUT;
  const from = app.x + 80,
    to = applications.x - 80,
    y = app.y;
  return `<!doctype html><html><head><style>
@font-face { font-family: Inter; src: url(${font("inter-latin-wght-normal.woff2")}); font-weight: 100 900; }
@font-face { font-family: Inter; src: url(${font("inter-cyrillic-wght-normal.woff2")}); font-weight: 100 900; unicode-range: U+0400-04FF; }
html, body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; }
body {
  font-family: Inter, sans-serif; color: #e2e5ea;
  background:
    radial-gradient(520px 300px at 50% 46%, rgba(95, 211, 170, 0.10), transparent 70%),
    radial-gradient(900px 520px at 50% -10%, #182030, #0b1019 70%);
}
svg { position: absolute; inset: 0; }
.title { position: absolute; top: 34px; width: 100%; text-align: center; }
.title b { display: block; font-size: 19px; font-weight: 600; letter-spacing: -0.01em; }
.title span { display: block; margin-top: 5px; font-size: 13px; color: #9aa3b2; }
.note {
  position: absolute; left: 70px; right: 70px; bottom: 26px; padding: 12px 18px;
  border-radius: 14px; border: 1px solid rgba(166, 235, 203, 0.14);
  background: rgba(18, 23, 34, 0.72); font-size: 11.5px; line-height: 1.5; color: #b9c0cb;
}
.note b { color: #a6ebcb; font-weight: 600; }
.note i { font-style: normal; color: #808a99; }
</style></head><body>
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="arrow" x1="${from}" y1="0" x2="${to}" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#5fd3aa" stop-opacity="0.15"/>
      <stop offset="1" stop-color="#86e6bf"/>
    </linearGradient>
  </defs>
  <g fill="none" stroke="rgba(166,235,203,0.06)" stroke-width="1">
    <ellipse cx="330" cy="200" rx="300" ry="96" transform="rotate(-8 330 200)"/>
    <ellipse cx="330" cy="200" rx="250" ry="150" transform="rotate(14 330 200)"/>
  </g>
  <g fill="#cdd2da">
    <circle cx="62" cy="96" r="1" opacity="0.5"/><circle cx="604" cy="78" r="1.2" opacity="0.45"/>
    <circle cx="588" cy="300" r="0.9" opacity="0.4"/><circle cx="96" cy="320" r="1.1" opacity="0.35"/>
    <circle cx="330" cy="118" r="0.8" opacity="0.4"/><circle cx="420" cy="292" r="0.8" opacity="0.3"/>
  </g>
  <path d="M ${from} ${y} Q ${(from + to) / 2} ${y - 26} ${to} ${y}"
    fill="none" stroke="url(#arrow)" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 9"/>
  <path d="M ${to - 13} ${y - 11} L ${to + 1} ${y} L ${to - 14} ${y + 8}"
    fill="none" stroke="#86e6bf" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
<div class="title"><b>Перетащите Orbit в «Программы»</b><span>Drag Orbit to Applications</span></div>
<div class="note">
  <b>Первый запуск:</b> откройте Orbit, нажмите «Готово», затем Системные настройки → Конфиденциальность и безопасность → «Всё равно открыть».<br>
  <i>First launch: open Orbit, click Done, then System Settings → Privacy &amp; Security → Open Anyway.</i>
</div>
</body></html>`;
}

async function main() {
  const out = path.join(root, "assets", "dmg");
  fs.mkdirSync(out, { recursive: true });
  // CHROMIUM_PATH: a Chromium other than Playwright's own download.
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  try {
    for (const scale of [1, 2]) {
      const page = await browser.newPage({
        viewport: { width: LAYOUT.width, height: LAYOUT.height },
        deviceScaleFactor: scale,
      });
      await page.setContent(html(), { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      const name = scale === 1 ? "background.png" : `background@${scale}x.png`;
      await page.screenshot({ path: path.join(out, name) });
      await page.close();
      console.log("Wrote assets/dmg/" + name);
    }
  } finally {
    await browser.close();
  }
}

module.exports = { LAYOUT };
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
