import { useWorkspace } from "../features/tasks/presentation/TasksContext";
import { createTranslator } from "../shared/i18n";
export function useT() {
  return createTranslator(useWorkspace().data.settings.language);
}
export function LanguageSelect() {
  const { data, act } = useWorkspace(),
    t = useT();
  return (
    <label className="language-picker">
      <span>{t("Язык")}</span>
      <select
        aria-label={t("Язык интерфейса")}
        value={data.settings.language}
        onChange={(e) =>
          void act("settings.update", {
            language: e.target.value === "en" ? "en" : "ru",
          })
        }
      >
        <option value="ru">Русский</option>
        <option value="en">English</option>
      </select>
    </label>
  );
}
