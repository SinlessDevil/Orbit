import { useWorkspace } from "../features/tasks/presentation/TasksContext";
import { createTranslator } from "../shared/i18n";
import { useState } from "react";
import { Select } from "../app/presentation/Select";
import type { Language } from "../shared/i18n";
export function useT() {
  return createTranslator(useWorkspace().data.settings.language);
}
export function LanguageSelect() {
  const { data, act } = useWorkspace(),
    t = useT();
  const [pending, setPending] = useState<Language | null>(null);
  return (
    <div className="language-picker">
      <span>{t("Язык")}</span>
      <Select
        label={t("Язык интерфейса")}
        value={pending ?? data.settings.language}
        busy={pending !== null}
        options={[
          { value: "ru", label: "Русский" },
          { value: "en", label: "English" },
        ]}
        onChange={(value) => {
          const language = value === "en" ? "en" : "ru";
          setPending(language);
          void act("settings.update", { language }).finally(() =>
            setPending(null),
          );
        }}
      />
    </div>
  );
}
