// English for Notes (note grid, quick capture, editor, labels, archive and
// trash). Keys are the Russian phrases used in t("…"); keep both together.
export const notesEnglish: Record<string, string> = {
  Заметки: "Notes",
  Заметка: "Note",
  ЗАМЕТКИ: "NOTES",
  МЕТКИ: "LABELS",
  Метки: "Labels",
  "Новая заметка": "New note",
  "Разделы заметок": "Note sections",
  "Все заметки": "All notes",
  "Архив заметок": "Notes archive",
  Корзина: "Trash",
  "Метки помогают собирать заметки по темам.": "Labels gather notes by topic.",
  "Меню метки {name}": "Label menu {name}",
  "Цвет метки": "Label color",
  "Удалить метку": "Delete label",
  "Новая метка": "New label",
  "Переименовать метку": "Rename label",
  "Удалить метку «{name}»?": "Delete label “{name}”?",
  "Заметки останутся, с них только снимется эта метка.":
    "The notes stay; only this label is removed from them.",
  "Открываем заметки…": "Opening notes…",
  "Вид заметок": "Notes layout",
  Сетка: "Grid",
  Список: "List",
  "Поиск заметок": "Search notes",
  "Найти в заметках…": "Search notes…",
  "Заметки из корзины можно восстановить, пока вы не удалите их навсегда.":
    "Notes in the trash can be restored until you delete them forever.",
  Закреплённые: "Pinned",
  Остальные: "Others",
  "Быстрая заметка": "Quick note",
  "Записать мысль…": "Capture a thought…",
  "Открыть заметку {title}": "Open note {title}",
  "Без названия": "Untitled",
  "Пустая заметка": "Empty note",
  Закрепить: "Pin",
  Открепить: "Unpin",
  "Вернуть из архива": "Unarchive",
  "В корзину": "Move to trash",
  "Удалить навсегда": "Delete forever",
  "В архиве": "Archived",
  "В корзине": "In trash",
  "Закрыть заметку": "Close note",
  "Заметка в корзине. Чтобы изменить её, сначала восстановите.":
    "This note is in the trash. Restore it to edit.",
  "Название заметки": "Note title",
  "Текст заметки": "Note text",
  "Создана {created} · изменена {updated}":
    "Created {created} · edited {updated}",
  "Цвет заметки": "Note color",
  "Метки заметки": "Note labels",
  "Меток пока нет.": "No labels yet.",
  "Перетащите файлы сюда или вставьте картинку из буфера ({paste}).":
    "Drop files here or paste an image ({paste}).",
  "Сделать обложкой": "Use as cover",
  "Убрать обложку": "Remove cover",
  "Удалить вложение ": "Delete attachment ",
  "Ничего не найдено": "Nothing found",
  "Попробуйте другие слова или очистите поиск.":
    "Try other words or clear the search.",
  "Архив пуст": "The archive is empty",
  "Сюда попадают заметки, которые не нужны каждый день.":
    "Notes you don't need every day go here.",
  "Корзина пуста": "The trash is empty",
  "Удалённые заметки появятся здесь.": "Deleted notes appear here.",
  "С этой меткой пока ничего нет": "Nothing with this label yet",
  "Новая заметка здесь сразу получит эту метку.":
    "A new note here gets this label right away.",
  "Здесь будут ваши заметки": "Your notes will live here",
  "Запишите мысль в строке выше или создайте заметку с текстом, картинками и файлами.":
    "Capture a thought above or create a note with text, images and files.",
  "Заметка перемещена в корзину.": "Note moved to the trash.",
  "Удалить заметку навсегда?": "Delete the note forever?",
  "Заметку и её вложения нельзя будет восстановить.":
    "The note and its attachments can't be restored.",
  "Очистить корзину": "Empty trash",
  "Очистить корзину?": "Empty the trash?",
  "Все заметки в корзине будут удалены без возможности восстановления.":
    "All notes in the trash will be deleted permanently.",
  // Note colors (colorName).
  "Без цвета": "No color",
  Шалфей: "Sage",
  Синий: "Blue",
  Фиолетовый: "Violet",
  Янтарный: "Amber",
  Розовый: "Rose",
  // Errors from the Notes service.
  "Заметка не найдена.": "Note not found.",
  "Заметка с таким идентификатором уже есть.":
    "A note with this id already exists.",
  "Закрепить можно только активную заметку.":
    "Only an active note can be pinned.",
  "Заметка уже в корзине.": "The note is already in the trash.",
  "Заметка не в корзине.": "The note is not in the trash.",
  "Окончательно удалить можно только из корзины.":
    "Only notes in the trash can be deleted forever.",
  "Заметка не пустая.": "The note is not empty.",
  "Заметка указана дважды.": "A note is listed twice.",
  "Порядок меняется только внутри одного раздела.":
    "Order changes only within one section.",
  "Заметка в корзине. Сначала восстановите её.":
    "The note is in the trash. Restore it first.",
  "Метка не найдена.": "Label not found.",
  "Метка с таким названием уже есть.": "A label with this name already exists.",
  "Название метки не может быть пустым": "Label name cannot be empty",
  "Это изображение не принадлежит заметке.":
    "This image doesn't belong to the note.",
  "Повреждено содержимое заметки.": "A note in the backup is damaged.",
  "Повреждена метка заметок.": "A notes label in the backup is damaged.",
  // Templates.
  "Новая заметка из шаблона": "New note from a template",
  "Из шаблона": "From a template",
  "Мои шаблоны": "My templates",
  "Все шаблоны": "All templates",
  "Сохранить как шаблон": "Save as template",
  "Создать заметку из шаблона": "Create a note from this template",
  "Удалить шаблон": "Delete template",
  "Удалить шаблон?": "Delete the template?",
  "Заметки, созданные из него, останутся.":
    "Notes created from it stay as they are.",
  "Шаблон сохранён. Он в разделе «Шаблоны».":
    "Template saved. Find it under Templates.",
  "Шаблоны — заготовки для новых заметок. Сохраните любую заметку как шаблон кнопкой в её окне.":
    "Templates are presets for new notes. Save any note as a template from its window.",
  "Своих шаблонов пока нет": "No templates of your own yet",
  "Откройте заметку и нажмите «Сохранить как шаблон». Готовые заготовки есть в меню у кнопки «Новая заметка».":
    "Open a note and choose “Save as template”. Ready-made presets are in the menu next to “New note”.",
  "Выполнено {done} из {total}": "{done} of {total} done",
  // Built-in templates (names, hints and starting text).
  "План с прогрессом": "Plan with progress",
  "Список дел с галочками": "A list of things to tick off",
  "Цель и шаги; прогресс виден на карточке":
    "Goal and steps; progress shows on the card",
  "Суть, как играется, риски и проверка":
    "Core idea, how it plays, risks and testing",
  "Что получилось, что улучшить, следующие шаги":
    "What went well, what to improve, next steps",
  "Даты, жильё и что взять с собой": "Dates, stay and what to pack",
  План: "Plan",
  Цель: "Goal",
  Шаги: "Steps",
  "Шаг 1": "Step 1",
  "Шаг 2": "Step 2",
  "Шаг 3": "Step 3",
  "Идея механики": "Game mechanic idea",
  Суть: "Core idea",
  "Как играется": "How it plays",
  "Почему интересно": "Why it's fun",
  Риски: "Risks",
  Проверка: "Testing",
  Прототип: "Prototype",
  "Тест с игроками": "Playtest",
  Ретро: "Retro",
  "Что получилось": "What went well",
  "Что улучшить": "What to improve",
  "Следующие шаги": "Next steps",
  Поездка: "Trip",
  "Даты и билеты": "Dates and tickets",
  Жильё: "Stay",
  "Взять с собой": "To pack",
  Паспорт: "Passport",
  Зарядка: "Charger",
  Аптечка: "First-aid kit",
  // Links, history.
  "Ссылка на заметку, задачу, звезду или макет":
    "Link to a note, task, star or design",
  "Пишите здесь. [[ — ссылка на заметку, задачу, звезду или макет":
    "Write here. Type [[ to link a note, task, star or design",
  "Объект удалён или недоступен": "Deleted or unavailable",
  "Ссылаются сюда": "Linked from",
  "История версий": "Version history",
  "Вернуть эту версию": "Restore this version",
  "Пока пусто. Версии сохраняются сами, пока вы редактируете заметку, — не чаще раза в 10 минут.":
    "Nothing yet. Versions are saved automatically while you edit, at most every 10 minutes.",
  // Markdown export and import.
  "Меню заметок": "Notes menu",
  "Экспорт в Markdown": "Export to Markdown",
  "Импорт из Markdown": "Import from Markdown",
  "Папка для экспорта заметок": "Folder for the notes export",
  "Импорт заметок из Markdown": "Import notes from Markdown",
  "Экспортировано заметок: {count}. Папка: {folder}":
    "Exported {count} notes to {folder}",
  "Импортировано заметок: {count}.": "Imported {count} notes.",
  "Файл слишком большой (больше 5 МБ) или недоступен.":
    "A file is larger than 5 MB or can't be read.",
  "Некорректный путь в экспорте.": "Invalid path in the export.",
  "Импортируйте не больше 500 файлов за раз.":
    "Import at most 500 files at a time.",
  // Errors from templates and history.
  "Это уже шаблон.": "This is already a template.",
  "Шаблон не найден.": "Template not found.",
  "Шаблон нельзя закрепить, архивировать или удалить в корзину.":
    "A template can't be pinned, archived or moved to the trash.",
  "Версия не найдена.": "Version not found.",
  "Эта версия принадлежит другой заметке.":
    "This version belongs to another note.",
  "Повреждена история заметки.": "A note's history in the backup is damaged.",
};
