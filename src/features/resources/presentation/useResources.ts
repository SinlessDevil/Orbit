// Resources ViewModel: the library snapshot, the chosen catalog and tab, the
// grid's search, filters and play mode, the open item, and the user's
// commands (new catalog, tags and note, instruction, open a folder, copy a
// request for the agent). Commands run one after another; each result is the
// new snapshot read from disk.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  NewResource,
  PickKind,
  ResourceItem,
  ResourceItemFields,
  ResourcesClient,
  ResourcesCommand,
  ResourcesSnapshot,
} from "../contracts";
import {
  agentRequest,
  groupByPack,
  packsOf,
  visibleItems,
  type ResourceFilter,
  type ResourceTab,
} from "./resourceSelectors";
import type { AppInteractions } from "../../../app/presentation/interactions";
import { createTranslator, type Language } from "../../../shared/i18n";
import { useAgentChanges } from "../../../app/presentation/useAgentChanges";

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
  const [data, setData] = useState<ResourcesSnapshot | null>(null),
    [error, setError] = useState(""),
    [pending, setPending] = useState(0),
    [catalogId, setCatalogId] = useState<string | null>(null),
    [tab, setTab] = useState<ResourceTab>("items"),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState<ResourceFilter>("all"),
    [pack, setPack] = useState(""),
    [playMode, setPlayMode] = useState<PlayMode>("hover"),
    [tileSize, setTileSize] = useState<TileSize>("m"),
    [openId, setOpenId] = useState<string | null>(null),
    [instruction, setInstruction] = useState<string | null>(null),
    [editor, setEditor] = useState<ResourceEditorState>(null);
  const queue = useRef(Promise.resolve());

  /** Runs one read or command after the previous one; failures notify. */
  const enqueue = useCallback(
    (work: () => Promise<ResourcesSnapshot>) => {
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
  const reload = useCallback(() => enqueue(() => client.load()), [enqueue]);
  useEffect(() => {
    if (active && !data) void reload();
  }, [active]);
  useAgentChanges("resources", () => void reload());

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

  const run = (command: ResourcesCommand) =>
    enqueue(() => client.execute(command));
  const selectCatalog = (id: string) => {
    setCatalogId(id);
    setOpenId(null);
    setPack("");
  };
  const actions = {
    reload,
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
    setTags: (item: ResourceItem, tags: string[]) =>
      catalog &&
      run({
        type: "item.update",
        catalogId: catalog.id,
        itemId: item.id,
        tags,
      }),
    setNote: (item: ResourceItem, note: string) =>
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
      item: ResourceItem,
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
    reveal: (item?: ResourceItem) =>
      client
        .reveal(catalog?.id, item?.id)
        .catch((e) => interactions.notify(String(e))),
    /** Opens data/library itself (made when missing). */
    revealLibrary: () =>
      client.reveal().catch((e) => interactions.notify(String(e))),
    async copyRequest(item: ResourceItem) {
      if (!catalog) return;
      try {
        await window.shell.copyText(agentRequest(item, catalog.title, t));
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
    open: (item: ResourceItem | null) => setOpenId(item?.id ?? null),
    /** The panel that makes a new item or edits one; null when closed. */
    editor,
    setEditor,
    instruction,
    actions,
  };
}
export type ResourcesViewModel = ReturnType<typeof useResources>;
