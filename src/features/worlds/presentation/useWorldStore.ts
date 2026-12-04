// Renderer copy of the Worlds snapshot and the save pipeline:
// loading, one serialized command queue, debounced view saves (camera/map
// viewport) and the flush the app's SaveCoordinator waits for on close,
// workspace changes, backup and restore.
import { useCallback, useEffect, useRef, useState } from "react";
import type { WorldCommand, WorldSnapshot, WorldsClient } from "../contracts";
import type { AppInteractions } from "../../../app/presentation/interactions";
import type { SaveCoordinator } from "../../../app/presentation/SaveCoordinator";
import { useAgentChanges } from "../../../app/presentation/useAgentChanges";

const empty: WorldSnapshot = {
  spaces: [],
  nodes: [],
  links: [],
  attachments: [],
  lastSpaceId: null,
};
const VIEW_SAVE_DELAY = 300;

export function useWorldStore(
  client: WorldsClient,
  active: boolean,
  interactions: AppInteractions,
  saves: SaveCoordinator,
  onLoaded: (snapshot: WorldSnapshot) => void,
) {
  const [data, setData] = useState<WorldSnapshot>(empty),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState(""),
    [loadAttempt, setLoadAttempt] = useState(0),
    [pending, setPending] = useState(0);
  const queue = useRef(Promise.resolve()),
    stateRef = useRef(data),
    viewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    pendingView = useRef<WorldCommand | null>(null),
    alive = useRef(true),
    onLoadedRef = useRef(onLoaded);
  stateRef.current = data;
  onLoadedRef.current = onLoaded;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(viewTimer.current);
    };
  }, []);
  /** Runs one write after the previous ones; the result replaces the snapshot. */
  const enqueue = useCallback(
    (
      fn: () => Promise<WorldSnapshot | null>,
    ): Promise<WorldSnapshot | null> => {
      setPending((n) => n + 1);
      const result = queue.current
        .then(fn)
        .then((s) => {
          if (s && alive.current) {
            stateRef.current = s;
            setData(s);
          }
          return s;
        })
        .catch((e) => {
          interactions.notify(e instanceof Error ? e.message : String(e));
          return null;
        })
        .finally(() => {
          if (alive.current) setPending((n) => n - 1);
        });
      queue.current = result.then(() => {});
      return result;
    },
    [client, interactions.notify],
  );
  const execute = useCallback(
    (c: WorldCommand) => enqueue(() => client.execute(c)),
    [enqueue, client],
  );
  const executeRef = useRef(execute);
  executeRef.current = execute;
  /** Sends the pending view save and waits until the queue is empty. */
  const flush = useCallback(async () => {
    clearTimeout(viewTimer.current);
    if (pendingView.current) {
      const c = pendingView.current;
      pendingView.current = null;
      await executeRef.current(c);
    }
    for (;;) {
      const current = queue.current;
      await current;
      if (current === queue.current) return;
    }
  }, []);
  useEffect(() => saves.register("worlds", flush), [saves, flush]);
  // An agent changed worlds: reload after the queued writes.
  useAgentChanges("worlds", () => {
    if (loaded) void enqueue(() => client.load());
  });
  /** Camera and viewport changes: only the latest one is saved, debounced. */
  const saveView = useCallback((c: WorldCommand) => {
    pendingView.current = c;
    clearTimeout(viewTimer.current);
    viewTimer.current = setTimeout(() => {
      if (pendingView.current) {
        const latest = pendingView.current;
        pendingView.current = null;
        void executeRef.current(latest);
      }
    }, VIEW_SAVE_DELAY);
  }, []);
  useEffect(() => {
    if (!active || loaded) return;
    let cancelled = false;
    client
      .load()
      .then((s) => {
        if (!cancelled) {
          setData(s);
          stateRef.current = s;
          onLoadedRef.current(s);
          setLoaded(true);
          setError("");
        }
      })
      .catch((e) => {
        if (!cancelled) setError(String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [active, loaded, client, loadAttempt]);
  const retryLoad = useCallback(() => {
    setError("");
    setLoadAttempt((n) => n + 1);
  }, []);
  return {
    data,
    stateRef,
    loaded,
    error,
    pending,
    enqueue,
    execute,
    flush,
    saveView,
    retryLoad,
  };
}
