import type { ReactNode } from "react";
import { LanguageProvider } from "../../platform/localization/presentation/LanguageProvider";
import { InteractionProvider, type AppInteractions } from "./interactions";
import {
  SaveCoordinatorProvider,
  type SaveCoordinator,
} from "./SaveCoordinator";
import { DesignProvider } from "../../features/design/presentation/DesignProvider";
import { WorldsProvider } from "../../features/worlds/presentation/WorldsProvider";
import {
  LinkedNotesProvider,
  type SectionNavigation,
} from "./LinkedNotesProvider";
import type { Language } from "../../shared/i18n";
export function ApplicationProviders({
  language,
  interactions,
  saves,
  worldsActive,
  notesActive,
  designActive,
  navigation,
  resetVersion,
  children,
}: {
  language: Language;
  interactions: AppInteractions;
  saves: SaveCoordinator;
  worldsActive: boolean;
  notesActive: boolean;
  designActive: boolean;
  navigation: SectionNavigation;
  resetVersion: number;
  children: ReactNode;
}) {
  return (
    <LanguageProvider language={language}>
      <InteractionProvider value={interactions}>
        <SaveCoordinatorProvider value={saves}>
          <WorldsProvider active={worldsActive} key={resetVersion}>
            <LinkedNotesProvider
              active={notesActive}
              navigation={navigation}
              key={resetVersion}
            >
              <DesignProvider active={designActive} key={resetVersion}>
                {children}
              </DesignProvider>
            </LinkedNotesProvider>
          </WorldsProvider>
        </SaveCoordinatorProvider>
      </InteractionProvider>
    </LanguageProvider>
  );
}
