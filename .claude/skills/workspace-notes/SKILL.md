---
name: workspace-notes
description: Write, import and organize notes in the user's Orbit app (formerly My Workspace) (Notes section) through the my-workspace MCP tools — notes as Markdown with checklists, labels, colors, pins and [[links]] to other notes, cards, stars and designs; find, edit and archive them. Use when the user asks to note down, save, copy or move notes (from Google Keep, a chat, a document), to summarize something "в заметки", or to change existing notes.
---

# Notes in Orbit

Notes are standalone documents (like Google Keep): a title, rich text, checklists inside the text, labels, a color, a pin. You work on the user's real data through MCP; changes appear in the app at once.

## 0. Before anything

1. `workspace_overview` → interface `language`, the note count, pinned notes and existing **labels**. Reuse existing labels (same meaning, any case) instead of inventing near-duplicates.
2. App not running → ask the user to open Orbit; access off → Settings → Agents (MCP).
3. Before creating, check for an existing note with the same topic: `notes_list { query }`. Update it instead of making a duplicate when the user means the same note.

## 1. One note = one topic

- A note holds one idea, list, plan, reference or log. Several topics → several notes in one `notes_create` call.
- **Title**: short and findable (`Цель 20k`, `План автоматизации сайта`), ≤ 60 characters, no emoji unless the source has them. A note may have no title when it is a single line.
- **Text**: Markdown. Supported: paragraphs, `#`–`###` headings, `-` and `1.` lists (nested by two spaces), checklist items `- [ ]` / `- [x]`, `>` quotes, ``` code, `**bold**`, `*italic*`, `~~strike~~`, `` `code` ``, `[text](https://…)`. Anything else stays plain text.
- **Checklists** for anything to do or to buy: `- [ ] item`, done ones `- [x] item`. Keep the source's order.
- **Labels**: 1–3 per note, broad (`Проекты`, `Финансы`, `Игры`, `Покупки`). A missing label is created.
- **Colors** (`default`, `sage`, `blue`, `violet`, `amber`, `rose`): keep the source's colors when importing (Keep teal → `sage`, red → `rose`, yellow/orange → `amber`, blue → `blue`, purple → `violet`); otherwise leave `default` and use color only to make something stand out.
- **Pin** only what the user keeps on top (a master to-do, a goal).

## 2. Links between items

- `[[Title of a note]]` links to a note with that title, also one created in the same call.
- `[[card:<id>|Title]]`, `[[star:<id>|Title]]`, `[[design:<id>|Title]]`, `[[note:<id>|Title]]` link by id (ids from the read tools). Use them when a note explains a card, a star or a design.
- An unknown `[[…]]` stays as plain text — don't rely on it.

## 3. Importing from elsewhere (Keep, a screenshot, a document)

1. Make one note per source note; keep its title, text, order, checklists (done items as `- [x]`), color and pin.
2. Fix obvious OCR noise, but never rewrite the user's wording, translate it, or "improve" it.
3. **Secrets**: never write passwords, tokens, keys or one-time codes into notes, even when the source shows them. Write `[скрыто — перенеси вручную]` (in the note's language) in their place and tell the user which notes had them.
4. Truncated source text ("…") stays truncated with a final `…` — don't invent the rest; say it was cut off in the source.
5. Send all notes in one `notes_create` call, then check with `notes_list`.

## 4. Change what exists

| The user says | Do |
| --- | --- |
| "дополни", "перепиши", "отметь пункт" | `notes_get`, then `notes_update { text }` with the whole new text (the old one stays in the note's history) |
| "переименуй", "покрась", "закрепи" | `notes_update` with only those fields |
| "поставь метки" | `notes_update { labels }` — the list replaces the note's labels |
| "удали" | `notes_archive` — it can be restored; say so |
| "верни" | `notes_archive { restore: true }` (find it with `notes_list { includeArchived: true }`) |

## 5. Report

2–3 lines: how many notes, which labels were created, anything hidden or uncertain (secrets, cut-off text).

## Tools

Read: `workspace_overview`, `notes_list { query, label, includeArchived, limit }`, `notes_get`.
Write: `notes_create { notes: [...] }`, `notes_update`, `notes_archive`.
This guide over MCP: `workspace_guide { section: "notes" }`.
