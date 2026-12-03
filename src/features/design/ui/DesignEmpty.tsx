// Empty states of the Design views and the notice when the editor is missing.
import { Archive, PenTool, SearchX, Trash2, Wrench } from "lucide-react";
import { useDesignModel } from "../presentation/DesignProvider";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";

export function DesignEmpty() {
  const vm = useDesignModel(),
    t = useTranslator();
  const [Icon, title, text] = vm.query
    ? [
        SearchX,
        t("Ничего не найдено"),
        t("Попробуйте другие слова или очистите поиск."),
      ]
    : vm.view === "archive"
      ? [
          Archive,
          t("Архив пуст"),
          t("Сюда попадают макеты, которые сейчас не в работе."),
        ]
      : vm.view === "trash"
        ? [Trash2, t("Корзина пуста"), t("Удалённые макеты появятся здесь.")]
        : [
            PenTool,
            t("Здесь будут ваши макеты"),
            t(
              "Создайте макет — экраны, иконки, схемы — или импортируйте файл .fig из Figma.",
            ),
          ];
  return (
    <div className="design-empty">
      <span className="design-empty-icon">
        <Icon size={30} strokeWidth={1.4} />
      </span>
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}

export function DesignEditorMissing() {
  const t = useTranslator();
  return (
    <div className="design-empty">
      <span className="design-empty-icon">
        <Wrench size={30} strokeWidth={1.4} />
      </span>
      <h2>{t("Редактор дизайна не собран")}</h2>
      <p>
        {t(
          "Список макетов работает, но открыть их нельзя. Соберите редактор командой npm run build:design-editor и перезапустите приложение.",
        )}
      </p>
    </div>
  );
}
