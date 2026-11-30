// Tasks ViewModel: owns the committed snapshot, the serialized command queue,
// pending/error reporting and registration with the shared SaveCoordinator.
// Views call `act` / `enqueue`; they never call window.workspace directly for writes.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Snapshot } from "../../../shared/types";
import type { SaveCoordinator } from "../../../app/presentation/SaveCoordinator";
import type { TasksCommandInput, TasksCommandName } from "../contracts";

const TOAST_MS = 6500;
const ELECTRON_PREFIX = /^Error: Error invoking remote method '[^']+': Error: /;

export function useTasksController(saves: SaveCoordinator) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [pending, setPending] = useState(0);
  const [toast, setToast] = useState("");
  const queue = useRef<Promise<void>>(Promise.resolve());
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  const notify = useCallback((message: string) => {
    setToast(message.replace(ELECTRON_PREFIX, ""));
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), TOAST_MS);
  }, []);
  const dismissToast = useCallback(() => setToast(""), []);

  /** Runs `fn` after every earlier operation; a returned snapshot becomes the state. */
  const enqueue = useCallback(
    (fn: () => Promise<Snapshot | null>): Promise<Snapshot | null> => {
      setPending((n) => n + 1);
      const result = queue.current
        .then(fn)
        .then((value) => {
          if (value) setData(value);
          return value;
        })
        .catch((e) => {
          notify(e instanceof Error ? e.message : String(e));
          return null;
        })
        .finally(() => setPending((n) => n - 1));
      queue.current = result.then(() => {});
      return result;
    },
    [notify],
  );

  const act = useCallback(
    <K extends TasksCommandName>(op: K, payload: TasksCommandInput<K>) =>
      enqueue(() => window.workspace.mutate(op, payload)),
    [enqueue],
  );

  /** Loads the committed snapshot (startup, after restore). Errors propagate. */
  const reload = useCallback(async () => {
    const snapshot = await window.workspace.load();
    setData(snapshot);
    return snapshot;
  }, []);

  useEffect(
    () =>
      saves.register("tasks", async () => {
        // Wait until the queue stops growing: commands queued during a flush count too.
        for (;;) {
          const current = queue.current;
          await current;
          if (current === queue.current) return;
        }
      }),
    [saves],
  );

  return { data, pending, toast, notify, dismissToast, enqueue, act, reload };
}

export type TasksController = ReturnType<typeof useTasksController>;
