import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useWorlds, type WorldsViewModel } from "./useWorlds";
import { createWorldsClient } from "../infrastructure/rendererClient";
import { useAppInteractions } from "../../../app/presentation/interactions";
import { useSaveCoordinator } from "../../../app/presentation/SaveCoordinator";
import { useLanguage } from "../../../platform/localization/presentation/LanguageProvider";
const Context = createContext<WorldsViewModel | null>(null);
export function WorldsProvider({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  const client = useMemo(() => createWorldsClient(window.worlds), []),
    vm = useWorlds(
      client,
      active,
      useLanguage(),
      useAppInteractions(),
      useSaveCoordinator(),
    );
  return <Context.Provider value={vm}>{children}</Context.Provider>;
}
export function useWorldsModel() {
  const vm = useContext(Context);
  if (!vm) throw new Error("Worlds provider is missing");
  return vm;
}
