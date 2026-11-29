import { createContext, useContext, type ReactNode } from "react";
import { createTranslator, type Language } from "../../../shared/i18n";
const Context = createContext<Language>("ru");
export function LanguageProvider({
  language,
  children,
}: {
  language: Language;
  children: ReactNode;
}) {
  return <Context.Provider value={language}>{children}</Context.Provider>;
}
export function useLanguage() {
  return useContext(Context);
}
export function useTranslator() {
  return createTranslator(useLanguage());
}
