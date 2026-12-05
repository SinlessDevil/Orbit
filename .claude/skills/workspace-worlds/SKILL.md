---
name: workspace-worlds
description: Decompose an idea (a game, a product, a story, a plan) into a world of stars in the user's Orbit app (formerly My Workspace) (Worlds / Созвездия section) through the my-workspace MCP tools — the main star, branches, leaves with readable texts, colors and cross links, created in one call and laid out automatically; read, extend, edit and link existing worlds. Use when the user says "разложи / декомпозируй идею в созвездии", "сделай мир", "добавь ветку", or asks to think an idea through visually.
---

# Worlds in Orbit: an idea as a constellation

A **world** is one idea seen as a constellation: the **main star** (the idea itself) in the center, **branches** (big areas of the idea) around it, **leaves** (concrete ideas, mechanics, questions) on the branches, and extra **links** between stars that depend on each other. The user reads it in 3D or as a map, opens a star and reads its text. So every star must be worth opening: a clear title and a text that explains it.

## 0. Before anything

1. `workspace_overview` → the interface `language` and the existing worlds.
2. App not running → ask the user to open Orbit; access off → Settings → Agents (MCP).
3. A new idea → a **new world** (never mix two ideas in one world). The same idea already has a world → read it with `worlds_get` and extend it with `worlds_add_stars` instead of making a second one.
4. If the source is a document, read all of it first and keep the user's terms, names and decisions. Where the source is unsure or silent, you may propose — but mark proposals as such in the text (`Предложение:`), don't present them as the user's decisions.

## 1. Think the structure first

Build the whole tree before calling anything:

- **Main star** = the idea's name (the world's `title`), with a `text`: the pitch in 3–6 lines (what it is, for whom, what makes it different), then a short list of the branches.
- **Branches: 5–9.** Each is a distinct area that does not overlap with its siblings. For a game, typical branches (take only what fits, rename to the idea's language):
  `Концепция и аудитория` · `Core loop` · `Механики` · `Сущности (юниты, техника, враги)` · `Прогрессия и экономика` · `Режимы и контент` · `Мир, сеттинг и арт` · `Мета и монетизация` · `Техника и платформы` · `Риски и открытые вопросы` · `Этапы разработки`.
  For a product: problem, users, features, data, interface, technology, launch, risks. For a story: world, characters, plot, themes, scenes.
- **Leaves: 3–8 per branch**, depth at most 3 (main → branch → leaf → detail). Deeper than that → make it a separate world or a text section.
- **One concept per star.** If a title needs "и", it is probably two stars.
- **Siblings are parallel**: same kind of thing, comparable size (not `Танки` next to `Цвет кнопки`).
- **A Риски и открытые вопросы branch** is almost always worth it: list what is unclear, what could fail, what needs a test.

## 2. Titles and texts

**Titles**: 1–5 words, a noun phrase, no numbering, no emoji, ≤ 40 characters: `Разрушаемые стены`, `Классы танков`, `Сезонный пропуск`. Unique within the world (links refer to stars by title).

**Texts** (Markdown, 3–15 lines, in the interface language) — what the reader needs to understand the star without asking:
```
Суть: одна-две строки.

- ключевая деталь / правило
- ещё одна
- числа, если они есть в источнике

Зачем: как это работает на идею целиком.
Открыто: что ещё не решено (если есть).
```
Keep facts from the source exact (names, numbers, references to other games). Prefer lists over long paragraphs. Every branch gets a text that summarizes its leaves in 2–4 lines.

## 3. Colors carry meaning

Stars have five colors: `violet`, `blue`, `mint`, `amber`, `rose`. Children inherit the branch color, so color **branches**, not every leaf:
- `amber` — the main star (set automatically) and the core: concept, core loop.
- `violet` — gameplay and mechanics, content.
- `blue` — systems, technology, economy, data.
- `mint` — world, art, audio, narrative, audience.
- `rose` — risks, open questions, problems.
Override a leaf's color only to flag it (e.g. a risky leaf inside a mechanics branch → `rose`).

## 4. Links: only meaningful ones

Extra links (not along the tree) show dependencies across branches: `from` / `to` are star titles, `label` 1–3 words (`требует`, `влияет на`, `противоречит`, `открывает`). 3–12 links for a full world; none is better than noise. A link along the tree (parent–child) or a repeated one is skipped.

## 5. Create in one call

`worlds_create { title, text, stars: [ { title, text, color, children: [ … ] } ], links: [ { from, to, label } ] }`

All or nothing; the stars are laid out automatically. If it fails, the error names the field — fix and resend the whole thing. Big worlds (60+ stars): create the main structure in one call, then add the biggest branches' details with `worlds_add_stars { parentId, stars }`.

Example (fragment):
```json
{
  "title": "Tank Arena",
  "text": "Суть: аркадные танковые бои сверху на разрушаемых картах.\n\n- 2–5 минут на бой\n- классы техники вместо одинаковых танков\n\nВетки: концепция, бой, техника, прогрессия, карты, риски.",
  "stars": [
    { "title": "Бой", "color": "violet", "text": "Суть: короткие матчи на одном экране.", "children": [
      { "title": "Разрушаемые стены", "text": "Суть: кирпич ломается, бетон — только тяжёлыми снарядами.\n\nЗачем: позиция меняется за бой." },
      { "title": "База", "text": "Суть: потеря базы — поражение, как в классике." }
    ]},
    { "title": "Риски", "color": "rose", "children": [
      { "title": "Баланс классов", "text": "Открыто: как не дать одному классу доминировать." }
    ]}
  ],
  "links": [ { "from": "Баланс классов", "to": "Разрушаемые стены", "label": "зависит от" } ]
}
```

## 5a. Images on stars

Stars can carry images from this computer (concept art, UI sprites, screenshots): `worlds_attach_images { starId, paths: ["C:\...\map.png"], cover? }` — absolute paths to PNG, JPEG, WEBP or GIF, up to 30 per call; the files are copied and the originals stay. In 3D the first eight float around the star, cover first; the first new image becomes the cover when the star has none.
- Attach where an image explains the star: a chapter → its map, a sticker set → the stickers, a character list → the portraits. Not every star needs one.
- Up to 8 are shown around a star, so pick the most telling ones and put the cover first.
- Images go on stars that exist: create the tree first, then attach.
- To see a star's files with their ids: `worlds_get { worldId, withFiles: true }` (each star gets `files: [{ id, name, mime, cover? }]`).
- To take files off a star: `worlds_remove_files { starId, attachmentIds }` — all or none, only the star's own files; the originals on the computer stay. To change the cover: `worlds_set_cover { starId, attachmentId }` (`null` removes it). Never drive the app's window for this.

## 6. Check and report

1. `worlds_get { worldId, withText: false }` — check the tree is as planned.
2. Report in 3–5 lines: the world, how many branches and stars, which parts are your proposals rather than the source, what is left open. Offer next steps (e.g. tasks for the first milestone with the Tasks guide).

## 7. Change what exists

| The user says | Do |
| --- | --- |
| "добавь ветку / раскрой эту звезду" | `worlds_add_stars { parentId, stars }` |
| "перепиши текст", "переименуй", "покрась" | `worlds_update_star` (text replaces the old one — read it first with `worlds_get`) |
| "перенеси звезду в другую ветку" | `worlds_update_star { parentId }` |
| "свяжи X и Y" | `worlds_link { worldId, links }` |
| "добавь картинки к звезде" | `worlds_attach_images { starId, paths }` |
| "убери эти картинки со звезды" | `worlds_get { withFiles: true }` → `worlds_remove_files { starId, attachmentIds }` |
| "сделай обложкой эту картинку" | `worlds_set_cover { starId, attachmentId }` |
| "удали мир" | `worlds_update { archived: true }` — restorable; say so |
| "удали звезду" | Agents do not delete stars: move it under a `Отброшено` branch with `worlds_update_star { parentId }`, or ask the user to delete it in the app |

## Tools

Read: `workspace_overview`, `worlds_list`, `worlds_get { worldId, withText, withFiles }`.
Write: `worlds_create`, `worlds_add_stars`, `worlds_update_star`, `worlds_link`, `worlds_attach_images`, `worlds_remove_files`, `worlds_set_cover`, `worlds_update`.
This guide over MCP: `workspace_guide { section: "worlds" }`.
