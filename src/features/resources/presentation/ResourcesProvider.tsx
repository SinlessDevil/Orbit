import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useResources, type ResourcesViewModel } from "./useResources";
import { createResourcesClient } from "../infrastructure/rendererClient";
import { useAppInteractions } from "../../../app/presentation/interactions";
import { useLanguage } from "../../../platform/localization/presentation/LanguageProvider";
const Context = createContext<ResourcesViewModel | null>(null);
/** Resources composition: bridge client and ViewModel; loads once active. */
export function ResourcesProvider({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  const client = useMemo(() => createResourcesClient(window.resources), []),
    vm = useResources(client, active, useLanguage(), useAppInteractions());
  return <Context.Provider value={vm}>{children}</Context.Provider>;
}
export function useResourcesModel() {
  const vm = useContext(Context);
  if (!vm) throw new Error("Resources provider is missing");
  return vm;
}
