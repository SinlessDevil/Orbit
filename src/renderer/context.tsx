import { createContext, useContext } from "react";
import type { Snapshot } from "../shared/types";
import { localeFor, type Language } from "../shared/i18n";
export interface AskOptions {
  title: string;
  label?: string;
  initial?: string;
  confirm?: boolean;
  danger?: boolean;
  submit?: string;
  description?: string;
}
export interface WorkspaceContextValue {
  data: Snapshot;
  act: (
    op: string,
    payload: Record<string, unknown>,
  ) => Promise<Snapshot | null>;
  files: (fn: () => Promise<Snapshot | null>) => Promise<Snapshot | null>;
  ask: (options: AskOptions) => Promise<string | null>;
  notify: (message: string) => void;
  openCard: (id: string) => void;
}
export const WorkspaceContext = createContext<WorkspaceContextValue | null>(
  null,
);
export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("Рабочее пространство не загружено");
  return value;
}
export const media = (hash: string, preview = true) =>
  `room://media/${hash}?preview=${preview ? "1" : "0"}`;
export function bytes(n: number, language: Language = "ru") {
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
export function shortDate(value: string, language: Language = "ru") {
  return new Date(value + "T12:00:00").toLocaleDateString(localeFor(language), {
    day: "numeric",
    month: "short",
  });
}
export function docText(value: string) {
  try {
    const collect = (n: any): string =>
      [n.text || "", ...(n.content || []).map(collect)].join(" ");
    return collect(JSON.parse(value));
  } catch {
    return "";
  }
}
