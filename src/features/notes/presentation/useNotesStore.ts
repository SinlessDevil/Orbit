// Renderer copy of the Notes snapshot and the save pipeline: loading, one
// serialized command queue, debounced text drafts per note, and the flush the
// app's SaveCoordinator waits for on close, workspace changes, backup and
// restore.
import { useCallback, useEffect, useRef, useState } from "react";
import type { NotesClient, NotesCommand, NotesSnapshot } from "../contracts";
import type { AppInteractions } from "../../../app/presentation/interactions";
import type { SaveCoordinator } from "../../../app/presentation/SaveCoordinator";
import { useAgentChanges } from "../../../app/presentation/useAgentChanges";

const empty: NotesSnapshot = { notes: [], labels: [], attachments: [] };
const DRAFT_SAVE_DELAY = 400;
type Draft = { title?: string; document?: string };

export function useNotesStore(
  client: NotesClient,
  active: boolean,
  interactions: AppInteractions,
  saves: SaveCoordinator,
) {
  const [data, setData] = useState<NotesSnapshot>(empty),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState(""),
    [loadAttempt, setLoadAttempt] = useState(0),
    [pending, setPending] = useState(0);
  const queue = useRef(Promise.resolve()),
    alive = useRef(true),
    drafts = useRef(new Map<string, Draft>()),
    draftTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(draftTimer.current);
    };
  }, []);
  /** Runs one write after the previous ones; the result replaces the snapshot. */
  const enqueue = useCallback(
    (fn: () => Promise<NotesSnapshot | null>) => {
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
  const execute = useCallback(
    (c: NotesCommand) => enqueue(() => client.execute(c)),
    [enqueue, client],
  );
  /** Sends every pending text draft as one update per note. */
  const sendDrafts = useCallback(() => {
    clearTimeout(draftTimer.current);
    const all = [...drafts.current];
    drafts.current.clear();
    return Promise.all(
      all.map(([id, draft]) => execute({ type: "note.update", id, ...draft })),
    );
  }, [execute]);
  /** Title and text edits: merged per note and saved after a short pause. */
  const saveDraft = useCallback(
    (id: string, draft: Draft) => {
      drafts.current.set(id, { ...drafts.current.get(id), ...draft });
      clearTimeout(draftTimer.current);
      draftTimer.current = setTimeout(
        () => void sendDrafts(),
        DRAFT_SAVE_DELAY,
      );
    },
    [sendDrafts],
  );
  /** Saves the drafts and waits until the queue is empty. */
  const flush = useCallback(async () => {
    await sendDrafts();
    for (;;) {
      const current = queue.current;
      await current;
      if (current === queue.current) return;
    }
  }, [sendDrafts]);
  useEffect(() => saves.register("notes", flush), [saves, flush]);
  // An agent changed notes: reload after the queued writes.
  useAgentChanges("notes", () => {
    if (loaded) void enqueue(() => client.load());
  });
  useEffect(() => {
    if (!active || loaded) return;
    let cancelled = false;
    client
      .load()
      .then((s) => {
        if (cancelled) return;
        setData(s);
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
  return {
    data,
    loaded,
    error,
    pending,
    enqueue,
    execute,
    saveDraft,
    sendDrafts,
    flush,
    retryLoad,
  };
}
