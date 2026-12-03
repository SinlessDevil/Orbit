import type { ReactNode } from "react";
import { LanguageProvider } from "../../platform/localization/presentation/LanguageProvider";
import { InteractionProvider, type AppInteractions } from "./interactions";
import {
  SaveCoordinatorProvider,
  type SaveCoordinator,
} from "./SaveCoordinator";
import { ConstellationsProvider } from "../../features/constellations/presentation/ConstellationsProvider";
import { NotesProvider } from "../../features/notes/presentation/NotesProvider";
import type { Language } from "../../shared/i18n";
export function ApplicationProviders({
  language,
  interactions,
  saves,
  constellationsActive,
  notesActive,
  resetVersion,
  children,
}: {
  language: Language;
  interactions: AppInteractions;
  saves: SaveCoordinator;
  constellationsActive: boolean;
  notesActive: boolean;
  resetVersion: number;
  children: ReactNode;
}) {
  return (
    <LanguageProvider language={language}>
      <InteractionProvider value={interactions}>
        <SaveCoordinatorProvider value={saves}>
          <ConstellationsProvider
            active={constellationsActive}
            key={resetVersion}
          >
            <NotesProvider active={notesActive} key={resetVersion}>
              {children}
            </NotesProvider>
          </ConstellationsProvider>
        </SaveCoordinatorProvider>
      </InteractionProvider>
    </LanguageProvider>
  );
}
