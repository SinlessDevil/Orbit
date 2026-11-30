// Formats a stored card activity record for the current language.
import {
  localeFor,
  translate,
  translateActivity,
  type Language,
} from "../../../shared/i18n";
import { decodeCardEvent } from "../domain/events";

export function activityText(language: Language, message: string): string {
  const event = decodeCardEvent(message);
  if (!event) return translateActivity(language, message);
  const t = (text: string) => translate(language, text);
  const quoted = (prefix: string, value: string) =>
    t(prefix) + value + (language === "en" ? "”" : "»");
  switch (event.type) {
    case "created":
      return t("Карточка создана");
    case "completed":
      return t("Задача отмечена выполненной");
    case "reopened":
      return t("Задача возвращена в работу");
    case "archived":
      return t("Карточка отправлена в архив");
    case "restored":
      return t("Карточка восстановлена");
    case "renamed":
      return t("Название изменено");
    case "dueSet":
      return (
        t("Установлен срок: ") +
        new Date(event.due + "T00:00:00").toLocaleDateString(
          localeFor(language),
          { day: "numeric", month: "long", year: "numeric" },
        )
      );
    case "dueCleared":
      return t("Срок убран");
    case "moved":
      return quoted("Перемещено в «", event.list);
    case "copiedFrom":
      return quoted("Создано из карточки «", event.card);
    case "templateCreated":
      return t("Создан шаблон");
    case "checklistAdded":
      return quoted("Добавлен чек-лист «", event.title);
    case "checklistRemoved":
      return quoted("Удалён чек-лист «", event.title);
    case "attachmentAdded":
      return quoted("Добавлено вложение «", event.name);
    case "attachmentRemoved":
      return quoted("Удалено вложение «", event.name);
  }
}
