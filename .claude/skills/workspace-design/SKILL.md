---
name: workspace-design
description: Put designs into the user's Orbit app (formerly My Workspace) (Design section, a Figma-like .fig editor) through the my-workspace MCP tools — boards of screens and asset sheets built from images into a .fig and imported, existing .fig files imported, designs listed, renamed and archived. Use when the user asks to "собери окна/экраны в фигме", lay out screenshots or mockups as a design board, or bring a .fig into the app.
---

# Design in Orbit

Designs are `.fig` documents opened in the app's built-in editor (open source, Figma format). Through MCP an agent can **list**, **import**, **rename** and **archive** designs, and **read and change the layers** of a design with the editor's own tools (`design_inspect`, `design_edit`): the app opens the design in its Design section, runs the calls there and keeps the edits as a new version. A whole new board is still faster to build as a `.fig` and import (sections 1–2).

## 0. Before anything

1. `workspace_overview` / `design_list` — what designs exist.
2. App not running → ask the user to open Orbit; access off → Settings → Agents (MCP).

## 1. A board of screens from images (the usual request)

"Собери все окна в фигме" from a folder of screenshots or mockups:

1. **Inventory** the folder: screens (one window each), asset sheets (avatars, icons, stickers…), references (an overview of an older board). Open unclear files (names like `Изображение ChatGPT…`) and name them by what they show.
2. **Order** screens by the player's path: home → map / chapters → content screens → customization → settings → results. Number names: `01 Главная`, `02 Карта: главы 1–2`. A gameplay view with another aspect ratio goes to its own section.
3. **Write a spec** (JSON):
   ```json
   { "title": "Puzzle Memories — ключевые экраны и листы ассетов",
     "sections": [
       { "title": "Ключевые экраны", "columns": 3,
         "images": [ { "name": "01 Главная", "path": "C:/…/01-home.png" } ] },
       { "title": "Листы ассетов", "columns": 2, "images": [ … ] } ] }
   ```
   Each image becomes a frame at its own pixel size with the image as its fill, named `name`; the editor shows the name above the frame, so no extra labels. Sections stack top to bottom with their titles.
4. **Build** the `.fig` with `scripts/design-editor/board-from-images.ts` (needs the editor checkout from `npm run build:design-editor`): copy it into `work/op` and run `bun run board-from-images.ts <spec.json> <out.fig>` there (Bun from `npm prefix -g`/node_modules/bun/bin).
5. **Import**: `design_import { path: "<absolute out.fig>", title }`.
6. **Replacing an earlier attempt**: import the new one, then `design_update { designId: <old>, archived: true }`.
7. **Check**: `design_list`; if you can take screenshots of the app, open the design and look at it (overlaps, missing images).

Limits: a `.fig` up to 100 MB (screens at full size are a few MB each); PNG images.

## 2. Screens laid out from layers (a real layout, not pictures)

"Сверстай экраны" from a sprite pack and its reference mockups:

1. **Find the layout.** A pack often has a manifest with each sprite's placement per screen (x, y, size, z order, mirror); use it instead of guessing. What it lacks (text, nodes placed by hand) read off the references: compare the reference with the sprites composed without text, and the regions that differ are the text boxes.
2. **Write a spec**: per screen its layers (`{ name, path, x, y, width, height, z, flip_x?, hidden? }` or an outline `{ rect, radius, stroke, weight, z }`) and texts (`{ text, style, size, box, align, z }`), named styles `[family, style, color, shadow]` and the installed font files (`fonts: { "Family|Style": "C:/Windows/Fonts/…" }`). Put text that sits on a plate or button in that layer's box.
3. **Preview** the spec by composing it (for example with Pillow) next to each reference and fix what is off before building.
4. **Build** with `scripts/design-editor/screens-from-layers.ts` in `work/op` (`bun run screens-from-layers.ts <spec.json> <out.fig>`): one frame per screen, sprites stretched to their boxes, one-line text shrunk to fit its box by the editor's own measure, references in a row below.
5. **Check** before importing: `bun run packages/cli/src/index.ts export <out.fig> --node <frame id> -o <png>` renders a frame with the editor's engine (`tree <out.fig> --depth 1` lists the ids). Then `design_import`.

Text uses fonts installed on this computer; on another machine the editor substitutes them.

## 3. Changing layers of an existing design

"Поправь кнопку на 3-м экране", "замени картинку", "переименуй слои":

1. `design_editor_tools` lists the editor's tools (about 100: reading, properties, text, fills, layout, components, export…); pass `tools: [names]` for their argument schemas before the first use.
2. **Read first**: `design_inspect { designId, calls: [{ tool: "get_page_tree", args: { depth: 2 } }] }`, then `find_nodes { name }` / `get_node { id }` for the layers you change. Ids look like `12:345`.
3. **Change** in one call: `design_edit { designId, calls: [ … ] }`. Typical calls: `update_node { id, x, y, width, height, visible, name }`, `set_text { id, text }`, `set_fill`, `set_image_fill { id, image_path: "C:/…/sprite.png", scale_mode: "CROP" }` (a local image instead of `image_data`), `clone_nodes`, `delete_nodes`, `create_shape { type, x, y, width, height, parent_id, name }` (a TEXT shape, then `set_text`), `group_nodes`, `set_layout`.
4. Calls run in order on the design's **current page** (`switch_page` changes it). If one fails, the rest do not run and the design reopens from its last saved version: nothing is half-applied.
5. Every `design_edit` is one new version in the design's history: the user can restore the previous one (History in the editor bar).
6. The app must be open; the window switches to Design and opens the design while the agent works. Not available: tools that need the internet (stock photos, web search) and those that run code from strings — `eval`, `render`, `replace_node` (the editor's frame refuses it). Many new layers at once: build a `.fig` (sections 1–2) and import it.

## 4. Other requests

| The user says | Do |
| --- | --- |
| "добавь этот .fig" | `design_import { path, title }` |
| "переименуй макет" | `design_update { designId, title }` |
| "удали макет" | `design_update { archived: true }` — restorable; say so |
| "поменяй кнопку на экране" | Section 3: `design_inspect` to find it, `design_edit` to change it |

## 5. Report

The design's title, how many frames and sections, which files you named yourself, what is not included and why.

## Tools

Read: `workspace_overview`, `design_list { includeArchived }`, `design_editor_tools`, `design_inspect`.
Write: `design_import`, `design_update`, `design_edit`.
This guide over MCP: `workspace_guide { section: "design" }`.
