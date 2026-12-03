// English for Design (design list, embedded editor, import/export and the
// service errors). Keys are the Russian phrases used in t("…"); keep both together.
export const designEnglish: Record<string, string> = {
  Макет: "Design",
  История: "History",
  "История сохранений": "Save history",
  "Закрыть историю": "Close history",
  "Пока пусто. Прошлые версии сохраняются сами, пока вы работаете с макетом, — не чаще раза в 10 минут.":
    "Nothing yet. Earlier versions are kept automatically while you work on the design, at most once every 10 minutes.",
  "Вернуть версию от {date}": "Restore the version from {date}",
  Вернуть: "Restore",
  "Версия макета не найдена.": "Design version not found.",
  "Повреждена история макета в резервной копии.":
    "A design's history in the backup is damaged.",
  Дизайн: "Design",
  ДИЗАЙН: "DESIGN",
  "Разделы дизайна": "Design sections",
  "Все макеты": "All designs",
  "Архив макетов": "Designs archive",
  "Новый макет": "New design",
  "Переименовать макет": "Rename design",
  "Удалить макет навсегда?": "Delete the design forever?",
  "Макет «{name}» нельзя будет восстановить.":
    "The design “{name}” cannot be restored.",
  "Все макеты в корзине будут удалены без возможности восстановления.":
    "All designs in the trash will be deleted permanently.",
  "Макет сохранён: {name}": "Design saved: {name}",
  "Изменён {date}": "Edited {date}",
  "Экспорт в .fig": "Export to .fig",
  "Импорт .fig": "Import .fig",
  "Найти макет…": "Find a design…",
  "Поиск макетов": "Search designs",
  "Открываем макеты…": "Opening designs…",
  "К макетам": "Back to designs",
  "Все изменения сохранены": "All changes saved",
  "Есть несохранённые изменения": "Unsaved changes",
  "Открываем редактор…": "Opening the editor…",
  "Редактор дизайна": "Design editor",
  "Здесь будут ваши макеты": "Your designs will be here",
  "Создайте макет — экраны, иконки, схемы — или импортируйте файл .fig из Figma.":
    "Create a design — screens, icons, diagrams — or import a .fig file from Figma.",
  "Сюда попадают макеты, которые сейчас не в работе.":
    "Designs you are not working on right now go here.",
  "Удалённые макеты появятся здесь.": "Deleted designs will appear here.",
  "Редактор дизайна не собран": "The design editor is not built",
  "Список макетов работает, но открыть их нельзя. Соберите редактор командой npm run build:design-editor и перезапустите приложение.":
    "The design list works, but designs cannot be opened. Build the editor with npm run build:design-editor and restart the app.",
  "Редактор закрыт.": "The editor is closed.",
  "Редактор дизайна не отвечает.": "The design editor does not respond.",
  "Не удалось сохранить макет.": "Could not save the design.",
  "Импорт макетов": "Import designs",
  "Экспорт макета": "Export design",
  "Макет не найден.": "Design not found.",
  "Макет уже в корзине.": "The design is already in the trash.",
  "Макет не в корзине.": "The design is not in the trash.",
  "Окончательно удалить можно только из корзины.":
    "Only designs in the trash can be deleted permanently.",
  "Макет с таким идентификатором уже есть.":
    "A design with this identifier already exists.",
  "Редактор передал пустой файл.": "The editor returned an empty file.",
  "Макет больше 100 МБ, его не сохранить.":
    "The design is larger than 100 MB and cannot be saved.",
  "Импортируйте не больше 30 файлов за раз.":
    "Import at most 30 files at a time.",
  "Макет в корзине. Сначала восстановите его.":
    "The design is in the trash. Restore it first.",
  "Повреждён макет в резервной копии.": "A design in the backup is damaged.",
  "Редактор дизайна не собран: выполните npm run build:design-editor.":
    "The design editor is not built: run npm run build:design-editor.",
  "Можно импортировать только файлы .fig.": "Only .fig files can be imported.",
};
