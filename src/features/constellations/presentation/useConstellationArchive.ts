import { useState } from "react";
import type { ConstellationCommand, ConstellationSnapshot } from "../contracts";

export function useConstellationArchive(
  spaces: ConstellationSnapshot["spaces"],
  execute: (
    command: ConstellationCommand,
  ) => Promise<ConstellationSnapshot | null>,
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
