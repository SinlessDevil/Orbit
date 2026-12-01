import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CameraView,
  ConstellationCommand,
  ConstellationSnapshot,
  ConstellationsClient,
  IdeaNode,
  MapViewport,
  NodeColor,
  Position3,
} from "../contracts";
import { descendantIds, documentText } from "../domain/rules";
import type { AppInteractions } from "../../../app/presentation/interactions";
import type { SaveCoordinator } from "../../../app/presentation/SaveCoordinator";
import { createTranslator, type Language } from "../../../shared/i18n";
import { useConstellationArchive } from "./useConstellationArchive";
const empty: ConstellationSnapshot = {
  spaces: [],
  nodes: [],
  links: [],
  attachments: [],
  lastSpaceId: null,
};
export function useConstellations(
  client: ConstellationsClient,
  active: boolean,
  language: Language,
  interactions: AppInteractions,
  saves: SaveCoordinator,
) {
  const [data, setData] = useState<ConstellationSnapshot>(empty),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState(""),
    [loadAttempt, setLoadAttempt] = useState(0),
    [pending, setPending] = useState(0),
    [spaceId, setSpaceId] = useState<string | null>(null),
    [selectedId, setSelectedId] = useState<string | null>(null),
    [scopeId, setScopeId] = useState<string | null>(null),
    [query, setQuery] = useState(""),
    [reading, setReading] = useState(false),
    [linkFrom, setLinkFrom] = useState<string | null>(null),
    [focus, setFocus] = useState<{ id: string; revision: number } | null>(null);
  const queue = useRef(Promise.resolve()),
    stateRef = useRef(data),
    viewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    pendingView = useRef<ConstellationCommand | null>(null),
    alive = useRef(true);
  stateRef.current = data;
  const t = createTranslator(language);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(viewTimer.current);
    };
  }, []);
  const enqueue = useCallback(
    (
      fn: () => Promise<ConstellationSnapshot | null>,
    ): Promise<ConstellationSnapshot | null> => {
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
    (c: ConstellationCommand) => enqueue(() => client.execute(c)),
    [enqueue, client],
  );
  const executeRef = useRef(execute);
  const archive = useConstellationArchive(data.spaces, execute);
  executeRef.current = execute;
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
  useEffect(() => saves.register("constellations", flush), [saves, flush]);
  useEffect(() => {
    if (!active || loaded) return;
    let cancelled = false;
    client
      .load()
      .then((s) => {
        if (!cancelled) {
          setData(s);
          stateRef.current = s;
          setSpaceId(s.lastSpaceId);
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
  const space =
    data.spaces.find((s) => s.id === spaceId && !s.archived) ||
    data.spaces.find((s) => !s.archived) ||
    null;
  const allNodes = useMemo(
    () => data.nodes.filter((n) => n.spaceId === space?.id),
    [data.nodes, space?.id],
  );
  const selected = allNodes.find((n) => n.id === selectedId) || null,
    scope =
      allNodes.find((n) => n.id === scopeId) ||
      allNodes.find((n) => n.id === space?.rootId) ||
      null;
  const scopeNodes = useMemo(() => {
    if (!scope) return [];
    const ids = descendantIds(allNodes, scope.id);
    return allNodes.filter((n) => ids.has(n.id));
  }, [allNodes, scope]);
  const breadcrumbs: IdeaNode[] = [];
  let cursor = scope;
  while (cursor) {
    breadcrumbs.unshift(cursor);
    cursor = allNodes.find((n) => n.id === cursor?.parentId) || null;
  }
  const searchResults = query.trim()
    ? allNodes.filter((n) =>
        (n.title + " " + documentText(n.document))
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase()),
      )
    : [];
  const parentOptions = selected
    ? allNodes.filter((n) => !descendantIds(allNodes, selected.id).has(n.id))
    : [];
  const selectedLinks = data.links.filter(
    (l) => l.sourceId === selected?.id || l.targetId === selected?.id,
  );
  const select = (id: string) => {
    if (linkFrom) {
      if (id !== linkFrom)
        void execute({ type: "link.create", sourceId: linkFrom, targetId: id });
      setLinkFrom(null);
    }
    setSelectedId(id);
    setFocus((f) => ({ id, revision: (f?.revision || 0) + 1 }));
  };
  const enter = (id: string) => {
    setScopeId(id);
    setSelectedId(id);
    setQuery("");
    setFocus((f) => ({ id, revision: (f?.revision || 0) + 1 }));
  };
  const changeSpace = async (id: string) => {
    await flush();
    setSpaceId(id);
    setSelectedId(null);
    setScopeId(null);
    setQuery("");
    setReading(false);
    setLinkFrom(null);
    setFocus(null);
    await execute({ type: "space.select", id });
  };
  const createSpace = async () => {
    const title = await interactions.ask({
      title: t("Новое пространство"),
      label: t("Название пространства"),
    });
    if (!title) return;
    const before = new Set(data.spaces.map((s) => s.id)),
      result = await execute({ type: "space.create", title });
    const created = result?.spaces.find((s) => !before.has(s.id));
    if (created) {
      setSpaceId(created.id);
      setScopeId(null);
      setSelectedId(created.rootId);
      setFocus(null);
    }
  };
  const renameSpace = async () => {
    if (!space) return;
    const title = await interactions.ask({
      title: t("Переименовать пространство"),
      label: t("Название"),
      initial: space.title,
    });
    if (title) await execute({ type: "space.update", id: space.id, title });
  };
  const archiveSpace = async () => {
    if (!space) return;
    if (
      await interactions.ask({
        title: t("Архивировать пространство?"),
        description: t("Узлы, тексты и изображения сохранятся."),
        confirm: true,
        submit: t("В архив"),
      })
    ) {
      await flush();
      await execute({ type: "space.update", id: space.id, archived: true });
      setSelectedId(null);
      setScopeId(null);
    }
  };
  const addNode = async (parentId?: string) => {
    if (!space) return;
    const parent = allNodes.find(
      (n) => n.id === (parentId || selected?.id || scope?.id || space.rootId),
    );
    if (!parent) return;
    const title = await interactions.ask({
      title: t("Новая звезда"),
      label: t("Название узла"),
      description: t("Добавится в ветку «{title}».", { title: parent.title }),
    });
    if (!title) return;
    const before = new Set(stateRef.current.nodes.map((n) => n.id)),
      result = await execute({
        type: "node.create",
        spaceId: space.id,
        parentId: parent.id,
        title,
      });
    const created = result?.nodes.find((n) => !before.has(n.id));
    if (created) {
      setSelectedId(created.id);
      setFocus((f) => ({ id: created.id, revision: (f?.revision || 0) + 1 }));
    }
  };
  const removeNode = async () => {
    if (!selected) return;
    const count = descendantIds(allNodes, selected.id).size;
    if (
      await interactions.ask({
        title: t("Удалить ветку?"),
        description: t(
          "Будет удалено узлов: {count}. Тексты и связи этой ветки тоже удалятся.",
          { count },
        ),
        confirm: true,
        danger: true,
        submit: t("Удалить"),
      })
    ) {
      const parentId = selected.parentId;
      await execute({ type: "node.delete", id: selected.id });
      setSelectedId(null);
      if (scopeId && descendantIds(allNodes, selected.id).has(scopeId))
        setScopeId(parentId);
    }
  };
  const saveView = (c: ConstellationCommand) => {
    pendingView.current = c;
    clearTimeout(viewTimer.current);
    viewTimer.current = setTimeout(() => {
      if (pendingView.current) {
        const latest = pendingView.current;
        pendingView.current = null;
        void executeRef.current(latest);
      }
    }, 300);
  };
  const setMode = async (mode: "map" | "space") => {
    if (space) {
      await flush();
      await execute({ type: "space.view", id: space.id, mode });
    }
  };
  const addFiles = async () => {
    if (selected) await enqueue(() => client.addFiles(selected.id));
  };
  const pasteImage = async () => {
    if (selected) {
      await enqueue(async () => {
        const s = await client.pasteImage(selected.id);
        if (!s) interactions.notify(t("В буфере обмена нет изображения."));
        return s;
      });
    }
  };
  const dropFiles = async (files: File[]) => {
    if (selected) await enqueue(() => client.dropFiles(selected.id, files));
  };
  return {
    data,
    loaded,
    error,
    pending,
    space,
    allNodes,
    nodes: scopeNodes,
    selected,
    scope,
    breadcrumbs,
    parentOptions,
    links: data.links.filter(
      (l) =>
        scopeNodes.some((n) => n.id === l.sourceId) &&
        scopeNodes.some((n) => n.id === l.targetId),
    ),
    selectedLinks,
    attachments: data.attachments.filter((a) => a.nodeId === selected?.id),
    query,
    setQuery,
    searchResults,
    reading,
    setReading,
    linkFrom,
    setLinkFrom,
    focus,
    archiveOpen: archive.archiveOpen,
    archivedSpaces: archive.archivedSpaces,
    setArchiveOpen: archive.setArchiveOpen,
    actions: {
      retryLoad: () => {
        setError("");
        setLoadAttempt((n) => n + 1);
      },
      execute,
      select,
      enter,
      changeSpace,
      createSpace,
      renameSpace,
      archiveSpace,
      addNode,
      removeNode,
      setMode,
      addFiles,
      pasteImage,
      dropFiles,
      toggleFavorite: () => {
        if (space)
          void execute({
            type: "space.update",
            id: space.id,
            favorite: !space.favorite,
          });
      },
      restoreSpace: archive.restoreSpace,
      changeTitle: (title: string) => {
        if (selected && title.trim())
          void execute({ type: "node.update", id: selected.id, title });
      },
      changeDocument: (document: string) => {
        if (selected)
          void execute({ type: "node.update", id: selected.id, document });
      },
      changeColor: (color: NodeColor) => {
        if (selected)
          void execute({ type: "node.update", id: selected.id, color });
      },
      changeParent: (parentId: string) => {
        if (selected)
          void execute({ type: "node.reparent", id: selected.id, parentId });
      },
      removeAttachment: async (id: string) => {
        if (
          await interactions.ask({
            title: t("Убрать вложение?"),
            confirm: true,
            submit: t("Убрать"),
          })
        )
          await execute({ type: "attachment.remove", id });
      },
      toggleCover: (id: string) => {
        if (selected)
          void execute({
            type: "attachment.cover",
            nodeId: selected.id,
            attachmentId: selected.coverId === id ? null : id,
          });
      },
      removeLink: (id: string) => execute({ type: "link.delete", id }),
      closeReader: () => {
        setSelectedId(null);
        setReading(false);
        setLinkFrom(null);
      },
      moveNode: (id: string, position: Position3) =>
        execute({ type: "node.move", id, position }),
      editNode: (
        id: string,
        patch: { title?: string; document?: string; color?: NodeColor },
      ) => execute({ type: "node.update", id, ...patch }),
      saveViewport: (viewport: MapViewport) => {
        if (space) saveView({ type: "space.view", id: space.id, viewport });
      },
      saveCamera: (camera: CameraView) => {
        if (space) saveView({ type: "space.view", id: space.id, camera });
      },
      connect: (sourceId: string, targetId: string) =>
        execute({ type: "link.create", sourceId, targetId }),
      openAttachment: (id: string) =>
        client.openAttachment(id).catch((e) => interactions.notify(String(e))),
      requestLink: (initial: string) =>
        interactions.ask({ title: t("Ссылка"), label: t("Адрес"), initial }),
      openExternal: (url: string) =>
        window.workspace
          .openExternal(url)
          .catch((e) => interactions.notify(String(e))),
    },
  };
}
export type ConstellationsViewModel = ReturnType<typeof useConstellations>;
