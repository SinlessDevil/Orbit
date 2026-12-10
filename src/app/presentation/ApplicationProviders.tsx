import type { ReactNode } from "react";
import { LanguageProvider } from "../../platform/localization/presentation/LanguageProvider";
import { InteractionProvider, type AppInteractions } from "./interactions";
import {
  SaveCoordinatorProvider,
  type SaveCoordinator,
} from "./SaveCoordinator";
import { DesignProvider } from "../../features/design/presentation/DesignProvider";
import { WorldsProvider } from "../../features/worlds/presentation/WorldsProvider";
import { ResourcesProvider } from "../../features/resources/presentation/ResourcesProvider";
import { LinkedSections, type SectionNavigation } from "./LinkedSections";
import type { Language } from "../../shared/i18n";
export function ApplicationProviders({
  language,
  interactions,
  saves,
  worldsActive,
  notesActive,
  designActive,
  resourcesActive,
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
  /** The library is read when its section is first shown. */
  resourcesActive: boolean;
  navigation: SectionNavigation;
  resetVersion: number;
  children: ReactNode;
}) {
  return (
    <LanguageProvider language={language}>
      <InteractionProvider value={interactions}>
        <SaveCoordinatorProvider value={saves}>
          {/* Link targets come from every section, so Worlds and Design
              wrap the Notes composition that builds them. */}
          <WorldsProvider active={worldsActive} key={resetVersion}>
            <DesignProvider
              active={designActive}
              onShow={() => navigation.toSection("design")}
              key={resetVersion}
            >
              <LinkedSections
                notesActive={notesActive}
                navigation={navigation}
                key={resetVersion}
              >
                <ResourcesProvider active={resourcesActive}>
                  {children}
                </ResourcesProvider>
              </LinkedSections>
            </DesignProvider>
          </WorldsProvider>
        </SaveCoordinatorProvider>
      </InteractionProvider>
    </LanguageProvider>
  );
}
