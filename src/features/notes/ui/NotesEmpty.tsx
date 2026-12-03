// Empty states of the Notes views: first note, empty label, archive, trash,
// and no search results.
import {
  Archive,
  LayoutTemplate,
  NotebookPen,
  SearchX,
  Tag,
  Trash2,
} from "lucide-react";
import { useNotesModel } from "../presentation/NotesProvider";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";

export function NotesEmpty() {
  const vm = useNotesModel(),
    t = useTranslator();
  const [Icon, title, text] = vm.query
    ? [
        SearchX,
        t("Ничего не найдено"),
        t("Попробуйте другие слова или очистите поиск."),
      ]
    : vm.view.kind === "archive"
      ? [
          Archive,
          t("Архив пуст"),
          t("Сюда попадают заметки, которые не нужны каждый день."),
        ]
      : vm.view.kind === "templates"
        ? [
            LayoutTemplate,
            t("Своих шаблонов пока нет"),
            t(
              "Откройте заметку и нажмите «Сохранить как шаблон». Готовые заготовки есть в меню у кнопки «Новая заметка».",
            ),
          ]
        : vm.view.kind === "trash"
          ? [Trash2, t("Корзина пуста"), t("Удалённые заметки появятся здесь.")]
          : vm.view.kind === "label"
            ? [
                Tag,
                t("С этой меткой пока ничего нет"),
                t("Новая заметка здесь сразу получит эту метку."),
              ]
            : [
                NotebookPen,
                t("Здесь будут ваши заметки"),
                t(
                  "Запишите мысль в строке выше или создайте заметку с текстом, картинками и файлами.",
                ),
              ];
  return (
    <div className="notes-empty">
      <span className="notes-empty-icon">
        <Icon size={30} strokeWidth={1.4} />
      </span>
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}
