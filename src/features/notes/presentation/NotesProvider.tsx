import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useNotes, type NotesViewModel } from "./useNotes";
import { createNotesClient } from "../infrastructure/rendererClient";
import { useAppInteractions } from "../../../app/presentation/interactions";
import { useSaveCoordinator } from "../../../app/presentation/SaveCoordinator";
import { useLanguage } from "../../../platform/localization/presentation/LanguageProvider";
const Context = createContext<NotesViewModel | null>(null);
/** Notes composition: bridge client and ViewModel; loads once first active. */
export function NotesProvider({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  const client = useMemo(() => createNotesClient(window.notes), []),
    vm = useNotes(
      client,
      active,
      useLanguage(),
      useAppInteractions(),
      useSaveCoordinator(),
    );
  return <Context.Provider value={vm}>{children}</Context.Provider>;
}
export function useNotesModel() {
  const vm = useContext(Context);
  if (!vm) throw new Error("Notes provider is missing");
  return vm;
}
