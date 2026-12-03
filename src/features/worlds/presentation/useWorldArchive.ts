import { useState } from "react";
import type { WorldCommand, WorldSnapshot } from "../contracts";

export function useWorldArchive(
  spaces: WorldSnapshot["spaces"],
  execute: (command: WorldCommand) => Promise<WorldSnapshot | null>,
) {
  const [archiveOpen, setArchiveOpen] = useState(false);
  return {
    archiveOpen,
    setArchiveOpen,
    archivedSpaces: spaces.filter((space) => space.archived),
    restoreSpace: (id: string) =>
      execute({ type: "space.update", id, archived: false }),
  };
}
