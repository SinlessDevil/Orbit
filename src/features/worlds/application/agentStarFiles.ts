// Agent use cases for a star's files: list them, detach some, choose the
// cover. They go through the same Worlds commands as the star panel's
// "Remove" and "Set as cover" buttons; detaching removes the star's
// reference only (the stored copy is cleaned up with the other unreferenced
// files, and the original on disk was never touched).
import type { WorldsService } from "./service";
import type { WorldSnapshot } from "../contracts";

export interface StarFile {
  id: string;
  name: string;
  mime: string;
  cover?: true;
}

/** A star's files in the order they were attached, the cover marked. */
export function starFiles(snapshot: WorldSnapshot, starId: string) {
  const star = snapshot.nodes.find((n) => n.id === starId);
  if (!star) throw new Error("Звезда не найдена.");
  const files: StarFile[] = snapshot.attachments
    .filter((a) => a.nodeId === starId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((a) => ({
      id: a.id,
      name: a.name,
      mime: a.mime,
      ...(a.id === star.coverId ? { cover: true as const } : {}),
    }));
  return { files, coverId: star.coverId ?? null };
}

/** Detaches files from a star, all or none; every id must be the star's. */
export function removeStarFiles(
  worlds: WorldsService,
  starId: string,
  attachmentIds: readonly string[],
) {
  return worlds.batch((run, read) => {
    const own = new Set(starFiles(read(), starId).files.map((f) => f.id));
    const foreign = attachmentIds.filter((id) => !own.has(id));
    if (foreign.length)
      throw new Error("Эти файлы не принадлежат звезде: " + foreign.join(", "));
    for (const id of new Set(attachmentIds))
      run({ type: "attachment.remove", id });
    return starFiles(read(), starId);
  });
}

/** Makes one of the star's images its cover, or clears it with null. */
export function setStarCover(
  worlds: WorldsService,
  starId: string,
  attachmentId: string | null,
) {
  return worlds.batch((run, read) => {
    starFiles(read(), starId);
    run({ type: "attachment.cover", nodeId: starId, attachmentId });
    return starFiles(read(), starId);
  });
}
