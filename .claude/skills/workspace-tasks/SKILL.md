---
name: workspace-tasks
description: Turn an idea, plan, project or to-do list into Kanban boards in the user's Orbit app (formerly My Workspace) (Tasks section) through the my-workspace MCP tools — create boards, lists, cards with descriptions, checklists, labels and due dates in one call; read, edit, move, tick and archive them. Use whenever the user asks to plan, decompose, break down, schedule or track work "in tasks", "on a board", "в тасках", "на доске", or to change cards that already exist.
---

# Tasks in Orbit: plans as boards

You work on the user's real data in the running app through MCP (`my-workspace` server). Everything you create appears in the app window at once. The user works alone and makes most of the content through you, then edits it by hand — so the result must be clean, consistent and ready to use, not a draft.

## 0. Before anything

1. Call `workspace_overview`. It gives the interface `language` (write every title, description and label in it unless the user says otherwise) and the boards with their ids.
2. If a tool answers that **Orbit is not running** (older bridges say My Workspace), tell the user to open the app and stop. Never start it yourself. If it says **agent access is turned off**, tell the user to turn it on in Settings → Agents (MCP).
3. Decide where the work goes:
   - The user names a board, or one clearly matches the topic → use it (`tasks_get_board` first).
   - A new project or topic → a **new board** named after the project (`Игра «Остров»`, not `Задачи` or `Новая доска`).
   - Unclear between two existing boards → ask one short question.
4. Never create a board, list or card that already exists: check titles on the board you read (case-insensitive, same meaning).

## 1. The model (what exists)

- **Board** — one project or area. Has its own **labels** (name + color).
- **List** (column) — ordered left to right.
- **Card** — ordered top to bottom in its list. Fields: title, description (Markdown), done, due date (YYYY-MM-DD), labels, checklists, comments, attachments (attachments are not available to you).
- **Checklist** — titled, with ordered items that are done or not.
- **Archive** — boards, lists and cards can be archived and restored. This is what "delete" means here. Nothing is removed for good through MCP; only the user empties the archive in Settings.
- A new board without lists gets three starter lists: `Нужно сделать / В процессе / Готово` (in English: To do / In progress / Done).

## 2. Choose the board's shape

Pick one shape per board and keep it:

| The user wants | Lists | Cards |
| --- | --- | --- |
| **Decompose a project** ("разложи идею игры на задачи") | Phases or areas in working order, 3–7 lists: `Прототип`, `Механики`, `Контент`, `Арт`, `Звук`, `Релиз` | 3–12 per list, all not done |
| **Track ongoing work** ("доска для текущих дел") | Workflow: `Бэклог`, `В работе`, `На проверке`, `Готово` (or keep the starters) | Start in the first list |
| **A one-off list** ("список покупок", "что сделать до пятницы") | Use an existing board's list or one list on a new board | Short cards, often checklist-like |

For a project decomposition you may add one final workflow list `Готово` only if the user wants to track progress on the same board.

## 3. Write good cards

**Title**
- An action with a result, imperative, starts with a verb: `Собрать прототип боя`, `Нарисовать иконки ресурсов`, `Написать сценарий обучения`.
- ≤ 60 characters, no numbering (`1.`), no trailing period, no emoji, no tags in brackets — labels do that.
- Specific: not `Арт`, but `Нарисовать 5 врагов первого биома`.

**Size**
- One card ≈ one deliverable doable in 0.5–2 days of focused work.
- Bigger → split into cards. Several small steps of one deliverable → one card with a checklist.

**Description** (Markdown, optional but valuable for non-obvious cards)
Use this compact structure; skip parts that add nothing:
```
Зачем: одна-две строки о цели.

Что сделать:
- шаг или требование
- ещё одно

Готово, когда: проверяемый результат.
```
Never put a to-do list in the description when it is a list of steps — use a **checklist**. Keep descriptions under ~15 lines.

**Checklists**
- 3–10 items, each a short action (`Настроить коллизии`, `Проверить на геймпаде`).
- Name it by its purpose: `Шаги`, `Проверка`, `Контент`.
- One or two checklists per card at most.

**Labels**
- 3–6 per board, by kind of work or by priority — not both systems at once unless asked.
- Colors (`sage`, `blue`, `violet`, `amber`, `rose`, `gray`) with meaning, the same across boards:
  - `rose` — срочно / баг; `amber` — важно; `blue` — код; `violet` — арт и дизайн; `sage` — контент и тексты; `gray` — прочее.
- Declare them once in `labels` of `tasks_create_board`; cards refer to them by name. A name not declared is created automatically with the next color.

**Due dates** — only when the user gives a deadline or a schedule. Compute relative dates ("через две недели") from today. Never invent deadlines.

**Done** — create cards not done, unless the user says something is already finished.

## 4. Create in one call

Build the whole structure first (in your head), then send **one** call:

- New board → `tasks_create_board { title, labels, lists: [{ title, cards: [...] }] }`
- New list on a board → `tasks_create_list { boardId, title, cards }`
- More cards in a list → `tasks_add_cards { listId, cards }`

Each call is all-or-nothing: if it fails, nothing was created — fix the input (the error says which field) and send it again. Do not split one plan into dozens of small calls.

Example: «Разложи прототип платформера на задачи, срок первой версии — 20 декабря»

```json
{
  "title": "Платформер: прототип",
  "labels": [
    { "title": "Код", "color": "blue" },
    { "title": "Арт", "color": "violet" },
    { "title": "Уровни", "color": "sage" }
  ],
  "lists": [
    { "title": "Основа", "cards": [
      { "title": "Настроить проект и сцену", "labels": ["Код"],
        "checklists": [{ "title": "Шаги", "items": ["Создать проект", "Настроить ввод", "Добавить камеру"] }] },
      { "title": "Сделать управление персонажем", "labels": ["Код"],
        "description": "Зачем: на этом держится весь прототип.\n\nГотово, когда: бег, прыжок и двойной прыжок ощущаются отзывчиво." }
    ]},
    { "title": "Уровни", "cards": [
      { "title": "Собрать первый уровень из блоков", "labels": ["Уровни"], "due": "2026-12-20" }
    ]},
    { "title": "Арт", "cards": [
      { "title": "Нарисовать заглушки персонажа и тайлов", "labels": ["Арт"] }
    ]}
  ]
}
```

## 5. Check and report

1. Read back with `tasks_get_board` (the call returned the ids).
2. Tell the user in 2–4 lines: the board, how many lists and cards, anything you assumed (e.g. "сроков не ставил"). Don't paste the whole structure back unless asked.

## 6. Change what exists

Always read first (`tasks_get_board`, then `tasks_get_card` for a card's description, checklist item ids and comments).

| The user says | Do |
| --- | --- |
| "переименуй", "поменяй описание", "поставь срок", "добавь метку" | `tasks_update_card` with only those fields. A new description **replaces** the old one: start from the old text when the user wants an addition. |
| "отметь сделанным" | `tasks_update_card { done: true }` |
| "отметь пункты" | `tasks_update_items` with item ids from `tasks_get_card` |
| "добавь шаги" | `tasks_add_checklist` |
| "перенеси в «В работе»", "подними наверх" | `tasks_move_card { listId, index }` (0 = top, omit = bottom) |
| "переименуй колонку/доску", "поменяй порядок колонок" | `tasks_rename` |
| "удали" (card, list, board) | `tasks_archive` — then say it is in the archive and can be restored. |
| "верни" | `tasks_archive { restore: true }` (archived items: read with `includeArchived: true`) |
| "запиши, что решили" | `tasks_add_comment` |

## 7. Don'ts

- Don't create duplicates, empty lists, or a card per word of the request.
- Don't put the entire plan into one card's description.
- Don't use numbering, emoji or brackets in titles.
- Don't invent deadlines, priorities or facts about the project; ask if the plan depends on them.
- Don't claim something was deleted permanently — it is archived.
- Don't touch boards the request is not about.

## Tools at a glance

Read: `workspace_overview`, `tasks_list_boards`, `tasks_get_board`, `tasks_get_card`.
Write: `tasks_create_board`, `tasks_create_list`, `tasks_add_cards`, `tasks_update_card`, `tasks_move_card`, `tasks_add_checklist`, `tasks_update_items`, `tasks_rename`, `tasks_archive`, `tasks_add_comment`.
This guide over MCP (for agents without skills): `workspace_guide { section: "tasks" }`.
