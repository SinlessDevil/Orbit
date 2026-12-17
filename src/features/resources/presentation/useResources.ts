// Resources ViewModel: the library snapshot, the chosen catalog and tab, the
// grid's search, filters and play mode, the open item, and the user's
// commands (new catalog, tags and note, instruction, open a folder, copy a
// request for the agent). The snapshot and the queue of reads and commands
// are in useLibrarySnapshot.
import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  ResourceFile,
  NewResource,
  PickKind,
  ListedResourceItem,
  ResourceItemFields,
  ResourcesClient,
  ResourcesCommand,
} from "../contracts";
import { agentRequest } from "./agentRequest";
import {
  groupByPack,
  packsOf,
  visibleItems,
  type ResourceFilter,
  type ResourceTab,
} from "./resourceSelectors";
import type { AppInteractions } from "../../../app/presentation/interactions";
import { createTranslator, type Language } from "../../../shared/i18n";
import { useLibrarySnapshot } from "./useLibrarySnapshot";

export type PlayMode = "hover" | "always";
export type ResourceEditorState =
  { kind: "new" } | { kind: "edit"; itemId: string } | null;
export type TileSize = "s" | "m" | "l";

export function useResources(
  client: ResourcesClient,
  active: boolean,
  language: Language,
  interactions: AppInteractions,
) {
  const t = createTranslator(language);
  const { data, error, pending, enqueue, refresh } = useLibrarySnapshot(
    client,
    active,
    interactions,
  );
  const [catalogId, setCatalogId] = useState<string | null>(null),
    [tab, setTab] = useState<ResourceTab>("items"),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState<ResourceFilter>("all"),
    [pack, setPack] = useState(""),
    [playMode, setPlayMode] = useState<PlayMode>("hover"),
    [tileSize, setTileSize] = useState<TileSize>("m"),
    [openId, setOpenId] = useState<string | null>(null),
    [instruction, setInstruction] = useState<string | null>(null),
    [editor, setEditor] = useState<ResourceEditorState>(null);

  const catalogs = data?.catalogs ?? [];
  const catalog =
    catalogs.find((c) => c.id === catalogId) ?? catalogs[0] ?? null;
  const items = useMemo(
    () => (catalog ? visibleItems(catalog.items, { query, filter, pack }) : []),
    [catalog, query, filter, pack],
  );
  const groups = useMemo(() => groupByPack(items), [items]);
  const packs = useMemo(() => packsOf(catalog?.items ?? []), [catalog]);
  const openItem = catalog?.items.find((i) => i.id === openId) ?? null;

  // The open item's files are read when its card opens (the list has none).
  const [openFiles, setOpenFiles] = useState<ResourceFile[] | null>(null);
  const openKey = catalog && openItem ? catalog.id + "\n" + openItem.id : null;
  // Another item: nothing shown until its files arrive. The same item after
  // a change keeps its list while it is read again.
  useEffect(() => setOpenFiles(null), [openKey]);
  useEffect(() => {
    if (!catalog || !openItem) return;
    let live = true;
    client
      .files(catalog.id, openItem.id)
      .then((files) => live && setOpenFiles(files))
      .catch((e) => live && interactions.notify(String(e)));
    return () => {
      live = false;
    };
  }, [openKey, openItem]);

  // The instruction is read when its tab is shown (and after it is saved).
  useEffect(() => {
    if (!catalog || tab !== "instruction") return;
    let live = true;
    setInstruction(null);
    client
      .instruction(catalog.id)
      .then((text) => live && setInstruction(text))
      .catch((e) => live && interactions.notify(String(e)));
    return () => {
      live = false;
    };
  }, [catalog?.id, tab]);

  /** Stable, so the grid's tiles are not drawn again when an item opens. */
  const open = useCallback(
    (item: ListedResourceItem | null) => setOpenId(item?.id ?? null),
    [],
  );

  const run = (command: ResourcesCommand) =>
    enqueue(() => client.execute(command));
  const selectCatalog = (id: string) => {
    setCatalogId(id);
    setOpenId(null);
    setPack("");
  };
  const actions = {
    /** Reads the library folder again (items laid out outside Orbit). */
    reload: refresh,
    async createCatalog() {
      const title = await interactions.ask({
        title: t("Новый каталог"),
        label: t("Название"),
        description: t(
          "Каталог — это папка в data/library: FX, Модели, Звуки. Ресурсы в нём — подпапки с manifest.json.",
        ),
      });
      if (!title?.trim()) return;
      if (await run({ type: "catalog.create", title }))
        selectCatalog(title.trim().replace(/\s+/g, " "));
    },
    setTags: (item: ListedResourceItem, tags: string[]) =>
      catalog &&
      run({
        type: "item.update",
        catalogId: catalog.id,
        itemId: item.id,
        tags,
      }),
    setNote: (item: ListedResourceItem, note: string) =>
      catalog &&
      note !== item.note &&
      run({
        type: "item.update",
        catalogId: catalog.id,
        itemId: item.id,
        note,
      }),
    async saveInstruction(text: string) {
      if (!catalog) return false;
      const ok = await run({
        type: "instruction.save",
        catalogId: catalog.id,
        text,
      });
      if (ok) setInstruction(text);
      return ok;
    },
    /** A file dialog in main; the page keeps only the token and name. */
    pick: (kind: PickKind) =>
      client.pick(kind).catch((e) => {
        interactions.notify(String(e));
        return null;
      }),
    /** A new item from picked files; it opens when made. */
    async createItem(input: Omit<NewResource, "catalogId">) {
      if (!catalog) return false;
      let made: string | null = null;
      const ok = await enqueue(async () => {
        const result = await client.createItem({
          ...input,
          catalogId: catalog.id,
        });
        made = result.itemId;
        return result.snapshot;
      });
      if (ok && made) {
        setTab("items");
        setOpenId(made);
      }
      return ok;
    },
    /** Changes fields and, when picked, replaces the preview and poster. */
    async editItem(
      item: ListedResourceItem,
      fields: ResourceItemFields,
      media: { preview?: string; poster?: string },
    ) {
      if (!catalog) return false;
      const catalogId = catalog.id;
      let ok = await run({
        type: "item.update",
        catalogId,
        itemId: item.id,
        ...fields,
      });
      for (const role of ["preview", "poster"] as const) {
        const token = media[role];
        if (ok && token)
          ok = await enqueue(() =>
            client.replaceMedia(catalogId, item.id, role, token),
          );
      }
      return ok;
    },
    /** Opens the catalog's folder, or an item's. */
    reveal: (item?: ListedResourceItem) =>
      client
        .reveal(catalog?.id, item?.id)
        .catch((e) => interactions.notify(String(e))),
    /** Opens data/library itself (made when missing). */
    revealLibrary: () =>
      client.reveal().catch((e) => interactions.notify(String(e))),
    async copyRequest(item: ListedResourceItem) {
      if (!catalog) return;
      try {
        // The card's own list when it is this item's, else read it now.
        const files =
          openItem?.id === item.id && openFiles
            ? openFiles
            : await client.files(catalog.id, item.id);
        await window.shell.copyText(
          agentRequest(
            { item, files, catalog, libraryPath: data?.path ?? "" },
            t,
          ),
        );
        interactions.notify(t("Запрос для агента скопирован"));
      } catch (e) {
        interactions.notify(String(e));
      }
    },
  };
  return {
    loaded: data !== null,
    error,
    pending,
    path: data?.path ?? "",
    catalogs,
    catalog,
    selectCatalog,
    tab,
    setTab,
    query,
    setQuery,
    filter,
    setFilter,
    pack,
    setPack,
    packs,
    playMode,
    setPlayMode,
    tileSize,
    setTileSize,
    items,
    groups,
    openItem,
    /** Files of the open item; null while they are read. */
    openFiles,
    open,
    /** The panel that makes a new item or edits one; null when closed. */
    editor,
    setEditor,
    instruction,
    actions,
  };
}
export type ResourcesViewModel = ReturnType<typeof useResources>;
