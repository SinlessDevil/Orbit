import type { ReactNode } from "react";
import { LanguageProvider } from "../../platform/localization/presentation/LanguageProvider";
import { InteractionProvider, type AppInteractions } from "./interactions";
import {
  SaveCoordinatorProvider,
  type SaveCoordinator,
} from "./SaveCoordinator";
import { WorldsProvider } from "../../features/worlds/presentation/WorldsProvider";
import { NotesProvider } from "../../features/notes/presentation/NotesProvider";
import type { Language } from "../../shared/i18n";
export function ApplicationProviders({
  language,
  interactions,
  saves,
  worldsActive,
  notesActive,
  resetVersion,
  children,
}: {
  language: Language;
  interactions: AppInteractions;
  saves: SaveCoordinator;
  worldsActive: boolean;
  notesActive: boolean;
  resetVersion: number;
  children: ReactNode;
}) {
  return (
    <LanguageProvider language={language}>
      <InteractionProvider value={interactions}>
        <SaveCoordinatorProvider value={saves}>
          <WorldsProvider active={worldsActive} key={resetVersion}>
            <NotesProvider active={notesActive} key={resetVersion}>
              {children}
            </NotesProvider>
          </WorldsProvider>
        </SaveCoordinatorProvider>
      </InteractionProvider>
    </LanguageProvider>
  );
}
