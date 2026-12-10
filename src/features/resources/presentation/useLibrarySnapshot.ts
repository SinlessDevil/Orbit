// The library snapshot in the window: reads and commands run one after
// another (each result is the new snapshot), reads asked for while one waits
// join it, and an agent's change is shown while the section is open or
// when it opens next, not read in the background.
import { useCallback, useEffect, useRef, useState } from "react";
import type { ResourcesClient, ResourcesView } from "../contracts";
import type { AppInteractions } from "../../../app/presentation/interactions";
import { useAgentChanges } from "../../../app/presentation/useAgentChanges";

export function useLibrarySnapshot(
  client: ResourcesClient,
  active: boolean,
  interactions: AppInteractions,
) {
  const [data, setData] = useState<ResourcesView | null>(null),
    [error, setError] = useState(""),
    [pending, setPending] = useState(0);
  const queue = useRef(Promise.resolve());

  /** Runs one read or command after the previous one; failures notify. */
  const enqueue = useCallback(
    (work: () => Promise<ResourcesView>) => {
      setPending((n) => n + 1);
      const run = queue.current.then(async () => {
        try {
          const next = await work();
          setData(next);
          setError("");
          return true;
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          setError(message);
          interactions.notify(message);
          return false;
        } finally {
          setPending((n) => n - 1);
        }
      });
      queue.current = run.then(() => {});
      return run;
    },
    [interactions],
  );

  /** A read queued and not started yet: requests meanwhile join it. */
  const waiting = useRef<{ fresh: boolean; run: Promise<boolean> } | null>(
    null,
  );
  /** `fresh` reads the library folder again; otherwise main's kept
   *  snapshot, which Orbit's and agents' changes keep current. */
  const read = useCallback(
    (fresh: boolean) => {
      const queued = waiting.current;
      if (queued && (queued.fresh || !fresh)) return queued.run;
      const entry = { fresh, run: Promise.resolve(false) };
      entry.run = enqueue(() => {
        if (waiting.current === entry) waiting.current = null;
        return fresh ? client.refresh() : client.load();
      });
      waiting.current = entry;
      return entry.run;
    },
    [enqueue, client],
  );

  // Leaving the section: the previews it played are not needed any more.
  useEffect(() => {
    if (active) return;
    // After the grid is gone from the page, so its pictures are unused.
    const timer = setTimeout(() => client.releaseImages(), 500);
    return () => clearTimeout(timer);
  }, [active]);

  /** An agent changed the library while the section was hidden. */
  const stale = useRef(false);
  useEffect(() => {
    if (!active) return;
    // Opened for the first time: the folder as it is now.
    if (!data) void read(true);
    else if (stale.current) void read(false);
    stale.current = false;
  }, [active]);
  useAgentChanges("resources", () => {
    if (active) void read(false);
    else stale.current = true;
  });

  return {
    data,
    error,
    pending,
    enqueue,
    /** Reads the library folder again (items laid out outside Orbit). */
    refresh: useCallback(() => read(true), [read]),
  };
}
