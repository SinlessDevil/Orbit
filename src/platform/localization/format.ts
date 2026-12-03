// Language-aware formatting of sizes and short dates.
import { localeFor, type Language } from "../../shared/i18n";
export function formatBytes(n: number, language: Language = "ru") {
  if (language === "en")
    return n < 1024
      ? n + " B"
      : n < 1024 ** 2
        ? (n / 1024).toFixed(1) + " KB"
        : n < 1024 ** 3
          ? (n / 1024 ** 2).toFixed(1) + " MB"
          : (n / 1024 ** 3).toFixed(2) + " GB";
  return n < 1024
    ? n + " Б"
    : n < 1024 ** 2
      ? (n / 1024).toFixed(1) + " КБ"
      : n < 1024 ** 3
        ? (n / 1024 ** 2).toFixed(1) + " МБ"
        : (n / 1024 ** 3).toFixed(2) + " ГБ";
}
/** Date and time of an ISO timestamp, e.g. "3 дек., 14:05". */
export function formatTimestamp(value: string, language: Language = "ru") {
  return new Date(value).toLocaleString(localeFor(language), {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
/** Day and month of a calendar date (YYYY-MM-DD) or ISO timestamp. */
export function formatShortDate(value: string, language: Language = "ru") {
  const date = value.length === 10 ? value + "T12:00:00" : value;
  return new Date(date).toLocaleDateString(localeFor(language), {
    day: "numeric",
    month: "short",
  });
}
