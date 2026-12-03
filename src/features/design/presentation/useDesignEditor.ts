// Controller of the open design: connects to the editor frame, opens the
// document's .fig, saves on Ctrl+S and shortly after edits, and lets the app's
// save flush (close, workspace change, backup) keep unsaved edits first.
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  DesignClient,
  DesignDocument,
  DesignSnapshot,
} from "../contracts";
import {
  createDesignFrame,
  designEditorUrl,
  type DesignFrame,
} from "../../../platform/design-editor/presentation/designFrame";

/** Edits are kept this long after the last change. */
const AUTOSAVE_DELAY = 1500;
export type DesignEditorStatus = "loading" | "ready" | "error";

export function useDesignEditor({
  document: doc,
  client,
  enqueue,
  setEditorFlush,
  language,
}: {
  document: DesignDocument;
  /** The app's interface language, shown by the editor too. */
  language: "ru" | "en";
  client: DesignClient;
  enqueue: (
    fn: () => Promise<DesignSnapshot | null>,
  ) => Promise<DesignSnapshot | null>;
  setEditorFlush: (fn: (() => Promise<void>) | null) => void;
}) {
  const frameRef = useRef<HTMLIFrameElement | null>(null),
    frame = useRef<DesignFrame | null>(null),
    edited = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    [status, setStatus] = useState<DesignEditorStatus>("loading"),
    [error, setError] = useState(""),
    [unsaved, setUnsaved] = useState(false),
    [attempt, setAttempt] = useState(0);
  const id = doc.id;
  /** Keeps .fig bytes as the document's new version; throws if it failed. */
  const keep = useCallback(
    async (bytes: Uint8Array) => {
      if (!(await enqueue(() => client.save(id, bytes))))
        throw new Error("Не удалось сохранить макет.");
    },
    [enqueue, client, id],
  );
  /** Exports the open document and keeps it in the shared write queue. */
  const saveNow = useCallback(async () => {
    clearTimeout(timer.current);
    const current = frame.current;
    if (!edited.current || !current) return;
    await enqueue(async () => client.save(id, await current.exportFile()));
  }, [enqueue, client, id]);
  useEffect(() => {
    setEditorFlush(saveNow);
    return () => setEditorFlush(null);
  }, [setEditorFlush, saveNow]);
  useEffect(() => {
    const iframe = frameRef.current;
    if (!iframe) return;
    let cancelled = false;
    const current = createDesignFrame(() => iframe.contentWindow, {
      onSave: keep,
      onEdited: (value) => {
        edited.current = value;
        setUnsaved(value);
        clearTimeout(timer.current);
        if (value)
          timer.current = setTimeout(() => void saveNow(), AUTOSAVE_DELAY);
      },
    });
    frame.current = current;
    edited.current = false;
    setUnsaved(false);
    setStatus("loading");
    iframe.src = designEditorUrl(location.origin, language);
    current
      .connect()
      .then(() => client.file(id))
      .then((bytes) => current.open(bytes, doc.title + ".fig"))
      .then(() => {
        if (!cancelled) setStatus("ready");
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
        setStatus("error");
      });
    return () => {
      cancelled = true;
      clearTimeout(timer.current);
      // Unsaved edits are kept by the flush that runs before closing.
      current.dispose();
      if (frame.current === current) frame.current = null;
    };
    // The frame opens once per document and per retry; renames do not reload it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, attempt]);
  return {
    frameRef,
    /** Changes on every reload, so the view mounts a fresh frame. */
    frameKey: attempt,
    status,
    error,
    unsaved,
    /** Opens the document's current file again (after a restore or a failure). */
    reload: () => {
      setError("");
      setAttempt((n) => n + 1);
    },
  };
}
