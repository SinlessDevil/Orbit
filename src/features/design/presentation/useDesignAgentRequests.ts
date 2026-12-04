// Agents' calls on a design's layers (MCP, design_inspect / design_edit):
// main asks the window; this shows the Design section, opens the design,
// waits for its editor and runs the calls there one request at a time, then
// answers main. The open editor registers how to run them (useDesignEditor).
import { useCallback, useEffect, useRef } from "react";
import type {
  DesignAgentRequest,
  DesignClient,
  DesignEditorCall,
  DesignSnapshot,
} from "../contracts";

/** The open editor's side: which design it shows and how it runs calls. */
export interface EditorAgentHandle {
  documentId: string;
  /** Each call's result; keeps a new version when `save`. */
  run(calls: DesignEditorCall[], save: boolean): Promise<unknown[]>;
}

const EDITOR_WAIT = 60_000;

export function useDesignAgentRequests({
  client,
  documents,
  reload,
  open,
  show,
}: {
  client: DesignClient;
  /** The designs the window knows (the request may name a newer one). */
  documents: DesignSnapshot["documents"];
  /** Loads the list again from main. */
  reload: () => Promise<DesignSnapshot | null>;
  /** Opens a design in this section (an open one keeps its edits first). */
  open: (id: string) => Promise<void>;
  /** Shows the Design section. */
  show: () => void;
}) {
  const editor = useRef<EditorAgentHandle | null>(null),
    known = useRef(documents),
    queue = useRef(Promise.resolve());
  known.current = documents;
  const setEditorAgent = useCallback((handle: EditorAgentHandle | null) => {
    editor.current = handle;
  }, []);
  /** The editor of `id` once it is mounted. */
  const editorOf = async (id: string) => {
    const until = Date.now() + EDITOR_WAIT;
    while (editor.current?.documentId !== id) {
      if (Date.now() > until) throw new Error("Макет не открылся в редакторе.");
      await new Promise((r) => setTimeout(r, 100));
    }
    return editor.current;
  };
  const handle = async (request: DesignAgentRequest) => {
    const find = (documents: DesignSnapshot["documents"]) =>
      documents.find((d) => d.id === request.designId && !d.trashedAt);
    if (!find(known.current) && !find((await reload())?.documents ?? []))
      throw new Error("Макет не найден.");
    show();
    await open(request.designId);
    return (await editorOf(request.designId)).run(request.calls, request.save);
  };
  const latest = useRef(handle);
  latest.current = handle;
  useEffect(
    () =>
      client.onAgentRequest((request) => {
        queue.current = queue.current.then(async () => {
          try {
            const results = await latest.current(request);
            await client.agentReply({ id: request.id, results });
          } catch (e) {
            await client
              .agentReply({
                id: request.id,
                error: e instanceof Error ? e.message : String(e),
              })
              .catch(() => {});
          }
        });
      }),
    [client],
  );
  return { setEditorAgent };
}
