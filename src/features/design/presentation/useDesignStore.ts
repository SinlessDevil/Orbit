// Renderer copy of the Design snapshot: loading once the section is first
// active, one serialized write queue, and the flush the app's SaveCoordinator
// waits for on close, workspace changes, backup and restore.
import { useCallback, useEffect, useRef, useState } from "react";
import type { DesignClient, DesignSnapshot } from "../contracts";
import type { AppInteractions } from "../../../app/presentation/interactions";
import type { SaveCoordinator } from "../../../app/presentation/SaveCoordinator";
import { useAgentChanges } from "../../../app/presentation/useAgentChanges";

const empty: DesignSnapshot = { documents: [] };

export function useDesignStore(
  client: DesignClient,
  active: boolean,
  interactions: AppInteractions,
  saves: SaveCoordinator,
) {
  const [data, setData] = useState<DesignSnapshot>(empty),
    [loaded, setLoaded] = useState(false),
    [editorAvailable, setEditorAvailable] = useState(true),
    [error, setError] = useState(""),
    [loadAttempt, setLoadAttempt] = useState(0),
    [pending, setPending] = useState(0);
  const queue = useRef(Promise.resolve()),
    alive = useRef(true),
    /** Extra flushes (the open editor's unsaved edits) run before the queue. */
    editorFlush = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  /** Runs one write after the previous ones; the result replaces the snapshot. */
  const enqueue = useCallback(
    (fn: () => Promise<DesignSnapshot | null>) => {
      setPending((n) => n + 1);
      const result = queue.current
        .then(fn)
        .then((s) => {
          if (s && alive.current) setData(s);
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
    [interactions.notify],
  );
  const flush = useCallback(async () => {
    await editorFlush.current?.();
    for (;;) {
      const current = queue.current;
      await current;
      if (current === queue.current) return;
    }
  }, []);
  useEffect(() => saves.register("design", flush), [saves, flush]);
  // An agent changed the list of designs: reload it after the queued writes.
  useAgentChanges("design", () => {
    if (loaded) void enqueue(() => client.load());
  });
  useEffect(() => {
    if (!active || loaded) return;
    let cancelled = false;
    Promise.all([client.load(), client.editorAvailable()])
      .then(([s, available]) => {
        if (cancelled) return;
        setData(s);
        setEditorAvailable(available);
        setLoaded(true);
        setError("");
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
  /** The open editor registers how to save its unsaved edits. */
  const setEditorFlush = useCallback((fn: (() => Promise<void>) | null) => {
    editorFlush.current = fn;
  }, []);
  return {
    data,
    loaded,
    editorAvailable,
    error,
    pending,
    enqueue,
    flush,
    retryLoad,
    setEditorFlush,
  };
}
