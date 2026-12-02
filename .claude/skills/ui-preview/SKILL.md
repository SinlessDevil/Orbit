---
name: ui-preview
description: Produce a UI mockup the user can open inside My Workspace's HTML preview (attach a self-contained .html to a card or idea), or capture screenshots of the app itself. Use when the user wants to see a generated design, screen or component, or to compare the app before and after a visual change.
---

# UI previews

## A. Mockup for the in-app preview
My Workspace previews `.html` attachments offline in a sandbox (`room-preview://`, CSP `default-src 'none'`, `sandbox="allow-scripts"`).

Write **one self-contained file**:
- all CSS in `<style>`, all JS in inline `<script>`;
- no CDN (Tailwind CDN, Google Fonts, unpkg…), no `fetch`, no external `<img src="https://…">` — they are blocked;
- images as `data:` URIs or inline SVG; system font stack;
- responsive: it is viewed at 390 px, 820 px and full width.

Save it in the user's project or `work/mockups/<name>.html` (never in `data/`), then tell the user: open a card or idea → Attach file → choose the `.html` → **Preview**.

## B. Screenshots of the app
- Main screens: `npm run build`, then `node scripts/ui-screens.cjs <name>` → `work/screens/<name>/` (welcome, board, card, 3D).
- Idea space with hubs and images: `node scripts/space-demo.cjs <name>`.
Both use isolated data directories. Colors come only from `src/renderer/styles/00-tokens.css` and the token block at the top of `constellations.css`.
- Compare with the Orbit references: `node scripts/orbit-compare.cjs <name>` seeds a board like `docs/design/orbit/03-tasks.png`, captures Welcome and Tasks at the reference window size and writes `compare-welcome.png` / `compare-tasks.png` (reference | app) to `work/screens/<name>/` (needs Python with Pillow).
