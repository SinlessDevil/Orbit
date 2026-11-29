import { createContext, useContext, useMemo, type ReactNode } from "react";
import {
  useConstellations,
  type ConstellationsViewModel,
} from "./useConstellations";
import { createConstellationsClient } from "../infrastructure/rendererClient";
import { useAppInteractions } from "../../../app/presentation/interactions";
import { useSaveCoordinator } from "../../../app/presentation/SaveCoordinator";
import { useLanguage } from "../../../platform/localization/presentation/LanguageProvider";
const Context = createContext<ConstellationsViewModel | null>(null);
export function ConstellationsProvider({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  const client = useMemo(
      () => createConstellationsClient(window.constellations),
      [],
    ),
    vm = useConstellations(
      client,
      active,
      useLanguage(),
      useAppInteractions(),
      useSaveCoordinator(),
    );
  return <Context.Provider value={vm}>{children}</Context.Provider>;
}
export function useConstellationsModel() {
  const vm = useContext(Context);
  if (!vm) throw new Error("Constellations provider is missing");
  return vm;
}
