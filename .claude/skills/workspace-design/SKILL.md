---
name: workspace-design
description: Put designs into the user's My Workspace app (Design section, a Figma-like .fig editor) through the my-workspace MCP tools — boards of screens and asset sheets built from images into a .fig and imported, existing .fig files imported, designs listed, renamed and archived. Use when the user asks to "собери окна/экраны в фигме", lay out screenshots or mockups as a design board, or bring a .fig into the app.
---

# Design in My Workspace

Designs are `.fig` documents opened in the app's built-in editor (open source, Figma format). Through MCP an agent can **list**, **import**, **rename** and **archive** designs. Layers inside a design are not edited over MCP yet: an agent builds a whole `.fig` and imports it; the user edits it in the editor.

## 0. Before anything

1. `workspace_overview` / `design_list` — what designs exist.
2. App not running → ask the user to open My Workspace; access off → Settings → Agents (MCP).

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

## 2. Other requests

| The user says | Do |
| --- | --- |
| "добавь этот .fig" | `design_import { path, title }` |
| "переименуй макет" | `design_update { designId, title }` |
| "удали макет" | `design_update { archived: true }` — restorable; say so |
| "поменяй кнопку на экране" | Not over MCP yet: tell the user it is edited in the editor, or rebuild and re-import the board if it is made of images |

## 3. Report

The design's title, how many frames and sections, which files you named yourself, what is not included and why.

## Tools

Read: `workspace_overview`, `design_list { includeArchived }`.
Write: `design_import`, `design_update`.
This guide over MCP: `workspace_guide { section: "design" }`.
