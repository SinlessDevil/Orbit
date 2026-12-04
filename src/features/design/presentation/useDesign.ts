// Design ViewModel: the list view, search, the open document and the user's
// commands (create, import, export, rename, archive, trash, restore, delete).
import { useCallback, useMemo, useState } from "react";
import type { DesignClient, DesignCommand, DesignDocument } from "../contracts";
import { documentsIn, viewCounts, type DesignView } from "./designSelectors";
import { useDesignStore } from "./useDesignStore";
import { useDesignAgentRequests } from "./useDesignAgentRequests";
import type { AppInteractions } from "../../../app/presentation/interactions";
import type { SaveCoordinator } from "../../../app/presentation/SaveCoordinator";
import { createTranslator, type Language } from "../../../shared/i18n";

export function useDesign(
  client: DesignClient,
  active: boolean,
  language: Language,
  interactions: AppInteractions,
  saves: SaveCoordinator,
  /** Shows the Design section (an agent's request opens a design). */
  show: () => void = () => {},
) {
  const store = useDesignStore(client, active, interactions, saves),
    t = createTranslator(language),
    [view, setView] = useState<DesignView>("all"),
    [query, setQuery] = useState(""),
    [openId, setOpenId] = useState<string | null>(null);
  const { data, enqueue } = store;
  const documents = useMemo(
    () => documentsIn(data.documents, view, query),
    [data.documents, view, query],
  );
  const counts = useMemo(() => viewCounts(data.documents), [data.documents]);
  const openDocument =
    data.documents.find((d) => d.id === openId && !d.trashedAt) || null;
  const run = (c: DesignCommand) => enqueue(() => client.execute(c));
  const confirm = (title: string, description: string, submit: string) =>
    interactions.ask({
      title,
      description,
      confirm: true,
      danger: true,
      submit,
    });
  const askTitle = (title: string, initial = "") =>
    interactions.ask({ title, label: t("Название"), initial });
  /** Closes the editor after its unsaved edits are kept. */
  const close = useCallback(async () => {
    await store.flush();
    setOpenId(null);
  }, [store.flush]);
  /** Opens a design; another open one keeps its unsaved edits first. */
  const open = async (id: string) => {
    if (openId && openId !== id) await store.flush();
    setOpenId(id);
  };
  const agents = useDesignAgentRequests({
    client,
    documents: data.documents,
    reload: () => enqueue(() => client.load()),
    open,
    show,
  });
  const changeView = (next: DesignView) => {
    setView(next);
    setQuery("");
  };
  return {
    ...store,
    client,
    view,
    setView: changeView,
    query,
    setQuery,
    documents,
    counts,
    openDocument,
    setEditorAgent: agents.setEditorAgent,
    actions: {
      open,
      close,
      create: async () => {
        const title = (
          await askTitle(t("Новый макет"), t("Без названия"))
        )?.trim();
        if (!title) return;
        const id = crypto.randomUUID();
        const s = await enqueue(() => client.create(id, title));
        if (s) {
          changeView("all");
          setOpenId(id);
        }
      },
      importFiles: async () => {
        const s = await enqueue(() => client.importFiles());
        if (s) changeView("all");
      },
      exportFile: async (d: DesignDocument) => {
        if (d.id === openId) await store.flush();
        try {
          const name = await client.exportFile(d.id);
          if (name) interactions.notify(t("Макет сохранён: {name}", { name }));
        } catch (e) {
          interactions.notify(e instanceof Error ? e.message : String(e));
        }
      },
      rename: async (d: DesignDocument) => {
        const title = (
          await askTitle(t("Переименовать макет"), d.title)
        )?.trim();
        if (title && title !== d.title)
          await run({ type: "document.rename", id: d.id, title });
      },
      archive: async (d: DesignDocument, archived: boolean) => {
        if (archived && d.id === openId) await close();
        await run({ type: "document.archive", id: d.id, archived });
      },
      trash: async (d: DesignDocument) => {
        if (d.id === openId) await close();
        await run({ type: "document.trash", id: d.id });
      },
      restore: (d: DesignDocument) =>
        run({ type: "document.restore", id: d.id }),
      remove: async (d: DesignDocument) => {
        if (
          await confirm(
            t("Удалить макет навсегда?"),
            t("Макет «{name}» нельзя будет восстановить.", { name: d.title }),
            t("Удалить навсегда"),
          )
        )
          await run({ type: "document.delete", id: d.id });
      },
      loadVersions: async (documentId: string) => {
        try {
          return await client.versions(documentId);
        } catch (e) {
          interactions.notify(e instanceof Error ? e.message : String(e));
          return [];
        }
      },
      /** Keeps unsaved edits, then makes the version current; true on success. */
      restoreVersion: async (documentId: string, versionId: string) => {
        await store.flush();
        return Boolean(
          await run({ type: "version.restore", id: documentId, versionId }),
        );
      },
      emptyTrash: async () => {
        if (
          await confirm(
            t("Очистить корзину?"),
            t(
              "Все макеты в корзине будут удалены без возможности восстановления.",
            ),
            t("Очистить корзину"),
          )
        )
          await run({ type: "trash.empty" });
      },
    },
  };
}
export type DesignViewModel = ReturnType<typeof useDesign>;
