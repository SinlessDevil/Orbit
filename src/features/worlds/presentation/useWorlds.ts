// Worlds ViewModel: navigation state (space, scope, selection,
// search, reading, linking) and the screen's actions. Loading and the save
// queue live in useWorldStore; derived screen data in
// worldSelectors. Views get one object and never write directly.
import { useMemo, useState } from "react";
import type {
  CameraView,
  IdeaSpace,
  WorldsClient,
  MapViewport,
  NodeColor,
  Position3,
  WorldView,
} from "../contracts";
import { descendantIds } from "../domain/rules";
import { layoutBranches } from "../domain/layout";
import type { AppInteractions } from "../../../app/presentation/interactions";
import type { SaveCoordinator } from "../../../app/presentation/SaveCoordinator";
import { createTranslator, type Language } from "../../../shared/i18n";
import { openExternalLink } from "../../../app/presentation/externalLinks";
import { useWorldArchive } from "./useWorldArchive";
import { useWorldStore } from "./useWorldStore";
import {
  breadcrumbsOf,
  openSpace,
  scopeNodesOf,
  scopeOf,
  selectWorldView,
} from "./worldSelectors";

export function useWorlds(
  client: WorldsClient,
  active: boolean,
  language: Language,
  interactions: AppInteractions,
  saves: SaveCoordinator,
) {
  const [spaceId, setSpaceId] = useState<string | null>(null),
    [selectedId, setSelectedId] = useState<string | null>(null),
    [scopeId, setScopeId] = useState<string | null>(null),
    [query, setQuery] = useState(""),
    [reading, setReading] = useState(false),
    [linkFrom, setLinkFrom] = useState<string | null>(null),
    [focus, setFocus] = useState<{ id: string; revision: number } | null>(null),
    // Positions before the last "Arrange" of this space, for its undo.
    [arranged, setArranged] = useState<{
      spaceId: string;
      positions: { id: string; position: Position3 }[];
    } | null>(null),
    // Bumped after an arrangement so the 3D view fits the new layout.
    [layoutRevision, setLayoutRevision] = useState(0);
  const store = useWorldStore(client, active, interactions, saves, (s) =>
    setSpaceId(s.lastSpaceId),
  );
  const { data, stateRef, enqueue, execute, flush, saveView } = store;
  const archive = useWorldArchive(data.spaces, execute);
  const t = createTranslator(language);
  const space = openSpace(data, spaceId);
  const allNodes = useMemo(
    () => data.nodes.filter((n) => n.spaceId === space?.id),
    [data.nodes, space?.id],
  );
  const scope = scopeOf(allNodes, scopeId, space);
  const scopeNodes = useMemo(
    () => scopeNodesOf(allNodes, scope),
    [allNodes, scope],
  );
  const breadcrumbs = breadcrumbsOf(allNodes, scope);
  const view = selectWorldView(
    data,
    { spaceId, selectedId, scopeId, query },
    allNodes,
    scopeNodes,
  );
  const { selected } = view;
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
      title: t("Новый мир"),
      label: t("Название мира"),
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
  /** The open world, or any world of the list (sidebar menu). */
  const renameSpace = async (target: IdeaSpace | null | undefined = space) => {
    if (!target) return;
    const title = await interactions.ask({
      title: t("Переименовать мир"),
      label: t("Название"),
      initial: target.title,
    });
    if (title && title !== target.title)
      await execute({ type: "space.update", id: target.id, title });
  };
  const archiveSpace = async () => {
    if (!space) return;
    if (
      await interactions.ask({
        title: t("Архивировать мир?"),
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
  const setMode = async (mode: WorldView) => {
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
    loaded: store.loaded,
    error: store.error,
    pending: store.pending,
    space,
    allNodes,
    nodes: scopeNodes,
    selected,
    scope,
    breadcrumbs,
    parentOptions: view.parentOptions,
    links: view.links,
    selectedLinks: view.selectedLinks,
    attachments: view.attachments,
    query,
    setQuery,
    searchResults: view.searchResults,
    reading,
    setReading,
    linkFrom,
    setLinkFrom,
    focus,
    layoutRevision,
    archiveOpen: archive.archiveOpen,
    archivedSpaces: archive.archivedSpaces,
    setArchiveOpen: archive.setArchiveOpen,
    actions: {
      retryLoad: store.retryLoad,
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
      /** Lays out every branch of the open space; returns false if nothing moved. */
      arrange: async () => {
        if (!space) return false;
        const positions = layoutBranches(allNodes);
        if (!positions.length) return false;
        const previous = allNodes.map((n) => ({
          id: n.id,
          position: n.position,
        }));
        const result = await execute({
          type: "nodes.move",
          spaceId: space.id,
          positions,
        });
        if (result) {
          setArranged({ spaceId: space.id, positions: previous });
          setLayoutRevision((r) => r + 1);
        }
        return !!result;
      },
      canUndoArrange: arranged?.spaceId === space?.id && !!arranged,
      undoArrange: async () => {
        if (!arranged) return;
        const alive = new Set(stateRef.current.nodes.map((n) => n.id));
        const positions = arranged.positions.filter((p) => alive.has(p.id));
        setArranged(null);
        if (positions.length) {
          await execute({
            type: "nodes.move",
            spaceId: arranged.spaceId,
            positions,
          });
          setLayoutRevision((r) => r + 1);
        }
      },
      toggleFavorite: (target: IdeaSpace | null | undefined = space) => {
        if (target)
          void execute({
            type: "space.update",
            id: target.id,
            favorite: !target.favorite,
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
      openExternal: (url: string) => openExternalLink(url, interactions.notify),
    },
  };
}
export type WorldsViewModel = ReturnType<typeof useWorlds>;
