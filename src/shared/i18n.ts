import { commonEnglish } from "./translations/common";
import { tasksEnglish } from "./translations/tasks";
import { worldsEnglish } from "./translations/worlds";
import { notesEnglish } from "./translations/notes";
import { designEnglish } from "./translations/design";
import { resourcesEnglish } from "./translations/resources";
export type Language = "ru" | "en";
/** English for every Russian key, assembled from the per-system parts. */
export const english: Record<string, string> = {
  ...commonEnglish,
  ...tasksEnglish,
  ...worldsEnglish,
  ...notesEnglish,
  ...designEnglish,
  ...resourcesEnglish,
};
export function localeFor(language: Language) {
  return language === "en" ? "en-US" : "ru-RU";
}
export function translate(
  language: Language,
  message: string,
  values: Record<string, string | number> = {},
) {
  const text =
    language === "en" && Object.hasOwn(english, message)
      ? english[message]
      : message;
  return text.replace(/\{(\w+)\}/g, (match, key) =>
    values[key] === undefined ? match : String(values[key]),
  );
}
export function createTranslator(language: Language) {
  return (message: string, values?: Record<string, string | number>) =>
    translate(language, message, values);
}
// Activity messages were stored in Russian in 0.1.0. Translate only their system
// wording, preserving the names and text supplied by the user.
export function translateActivity(language: Language, message: string) {
  if (language === "ru") return message;
  if (Object.hasOwn(english, message)) return english[message];
  const quoted = [
    "Добавлен чек-лист «",
    "Добавлено вложение «",
    "Перемещено в «",
    "Создано из карточки «",
    "Удалено вложение «",
    "Удалён чек-лист «",
  ];
  for (const prefix of quoted)
    if (message.startsWith(prefix) && message.endsWith("»"))
      return english[prefix] + message.slice(prefix.length, -1) + "”";
  const prefix = "Установлен срок: ";
  if (message.startsWith(prefix))
    return english[prefix] + message.slice(prefix.length);
  return message;
}
export function cardCount(language: Language, count: number) {
  if (language === "en") return `${count} ${count === 1 ? "card" : "cards"}`;
  const mod10 = count % 10,
    mod100 = count % 100;
  const word =
    mod100 >= 11 && mod100 <= 14
      ? "карточек"
      : mod10 === 1
        ? "карточка"
        : mod10 >= 2 && mod10 <= 4
          ? "карточки"
          : "карточек";
  return `${count} ${word}`;
}
