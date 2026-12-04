import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useDesign, type DesignViewModel } from "./useDesign";
import { createDesignClient } from "../infrastructure/rendererClient";
import { useAppInteractions } from "../../../app/presentation/interactions";
import { useSaveCoordinator } from "../../../app/presentation/SaveCoordinator";
import { useLanguage } from "../../../platform/localization/presentation/LanguageProvider";
const Context = createContext<DesignViewModel | null>(null);
/** Design composition: bridge client and ViewModel; loads once first active. */
export function DesignProvider({
  active,
  onShow,
  children,
}: {
  active: boolean;
  /** Shows the Design section (an agent's request opens a design). */
  onShow: () => void;
  children: ReactNode;
}) {
  const client = useMemo(() => createDesignClient(window.design), []),
    vm = useDesign(
      client,
      active,
      useLanguage(),
      useAppInteractions(),
      useSaveCoordinator(),
      onShow,
    );
  return <Context.Provider value={vm}>{children}</Context.Provider>;
}
export function useDesignModel() {
  const vm = useContext(Context);
  if (!vm) throw new Error("Design provider is missing");
  return vm;
}
