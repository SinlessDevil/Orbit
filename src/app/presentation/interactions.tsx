import { createContext, useContext, type ReactNode } from "react";
export interface AskOptions {
  title: string;
  label?: string;
  initial?: string;
  confirm?: boolean;
  danger?: boolean;
  submit?: string;
  description?: string;
}
export interface AppInteractions {
  ask(options: AskOptions): Promise<string | null>;
  notify(message: string): void;
}
const Context = createContext<AppInteractions | null>(null);
export function InteractionProvider({
  value,
  children,
}: {
  value: AppInteractions;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useAppInteractions() {
  const value = useContext(Context);
  if (!value) throw new Error("App interactions provider is missing");
  return value;
}
