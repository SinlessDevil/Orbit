---
name: mockup-to-ui
description: Turn a mockup or reference image (e.g. docs/design/orbit/*.png, an AI-generated concept, a screenshot the user pastes) into My Workspace UI by measuring colors, mapping them to tokens, implementing with the glass recipe and comparing side by side. Use when the user asks to match a design, mockup, reference or "make it look like this picture".
---

# Mockup → UI

Measure, don't eyeball. Every step runs locally; nothing is uploaded.

## 1. Read the reference
- Open the image with Read; crop details with Pillow (`Image.open(p).crop(box)`) into the scratchpad and look again. Note layout, sizes, materials (glass, glow), states.
- Write the differences/plan into `docs/DESIGN-*.md` before coding (owner preference: plan, then do all of it).

## 2. Measure colors
```
python -I scripts/palette.py <image> --box X0,Y0,X1,Y1 -k 6     # dominant colors of a region
python -I scripts/palette.py <image> --pick X,Y X,Y              # exact pixels (accents, text)
```
Each color is matched to the nearest opaque token in `src/renderer/styles/00-tokens.css` with ΔE (CIE76): < 3 invisible, 3–10 noticeable, > 10 different. Translucent tokens (`--frost-*`, `--glow-*`, `--glass-*`) are skipped: judge them on the composed screenshot.

## 3. Implement
- Change token **values** first (retheme), add tokens only when no step fits; never literal hex in rules (`tests/styles.test.ts`).
- Surfaces: pick a material from `styles/01-materials.css` (`--mat-panel|surface|card|control|accent|primary-bg` + `-shadow`; transparent 1px border). Tune the material, not single components. A material = base fill + key light top-left + colored reflex bottom-right + edge highlight/bevel/inner depth + contact and ambient shadows.
- Orbits and star bloom are SVG (`OrbitBackdrop.tsx`, colors in `02-orbits.css`), brightness varies along the path via gradient stops; stars sit on the orbits.
- Lighting: local `radial-gradient` light sources and bloomed stars, not broad washes; decor in `::before/::after`, `pointer-events: none`, inside element bounds.
- Motion goes to `styles/12-motion.css`, gated by `prefers-reduced-motion`.
- Keep file size limits (AGENTS.md); split a CSS part rather than growing one past ~400 lines.

## 4. Compare
```
npm run build
node scripts/orbit-compare.cjs <name>      # Welcome + reference-like board, reference | app images
```
Read `work/screens/<name>/compare-*.png`, list what still differs, fix, repeat. For other screens use `node scripts/ui-screens.cjs <name>` and crop the same region from both images.

## 5. Verify
Run the `verify` skill (unit tests + Electron scenarios). Report what matched, what did not and why (e.g. missing images or features), and send the comparison images to the user.
