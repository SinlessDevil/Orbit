// English for Design (design list, embedded editor, import/export and the
// service errors). Keys are the Russian phrases used in t("…"); keep both together.
export const designEnglish: Record<string, string> = {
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
