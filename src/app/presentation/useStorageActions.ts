// Controller of the Settings panel's data part: the data folder by category
// (main data, archive and trash, history, unused files, cache, backups), and
// one operation at a time: clear history, clear the cache, remove unused
// files, delete chosen backups, back up and restore. Every write waits for
// pending saves first and asks for confirmation where data goes away; errors
// become notifications. The panel only renders this state and calls these.
import { useCallback, useEffect, useState } from "react";
import type { DataUsage } from "../../platform/files/contracts";
import { useSaveCoordinator } from "./SaveCoordinator";
import type { AppInteractions } from "./interactions";

export function useStorageActions({
  notify,
  ask,
  t,
  onReload,
}: Pick<AppInteractions, "notify" | "ask"> & {
  t: (text: string, values?: Record<string, string>) => string;
  /** Reloads every section after their data changed (restore, history). */
  onReload: () => Promise<void>;
}) {
  const saves = useSaveCoordinator();
  const [usage, setUsage] = useState<DataUsage | null>(null),
    [busy, setBusy] = useState("");
  const load = useCallback(
    () =>
      window.workspace
        .dataUsage()
        .then(setUsage)
        .catch((e) => notify(String(e))),
    [notify],
  );
  useEffect(() => {
    void load();
  }, [load]);
  /** Runs one storage operation at a time and shows its name while busy. */
  async function task(name: string, fn: () => Promise<void>) {
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      notify(String(e));
    } finally {
      setBusy("");
    }
  }
  const confirm = (title: string, description: string, submit: string) =>
    ask({ title, description, submit, confirm: true, danger: true });
  return {
    usage,
    busy,
    openDataFolder: () =>
      void window.workspace.openDataFolder().catch((e) => notify(String(e))),
    cleanUnused: async () => {
      if (
        !(await confirm(
          t("Очистить неиспользуемые вложения?"),
          t(
            "Будут удалены только файлы, которые не используются в задачах, заметках и мирах, включая архив, корзину и шаблоны.",
          ),
          t("Очистить"),
        ))
      )
        return;
      await task(t("Очистка…"), async () => {
        await saves.flush();
        await window.workspace.cleanStorage();
        await load();
        notify(t("Неиспользуемые файлы удалены"));
      });
    },
    clearHistory: async () => {
      if (
        !(await confirm(
          t("Очистить историю изменений?"),
          t(
            "Будут удалены события карточек, прошлые версии заметок и прошлые сохранения макетов. Сами задачи, заметки, макеты, их отметки и чек-листы не изменятся.",
          ),
          t("Очистить историю"),
        ))
      )
        return;
      await task(t("Очистка…"), async () => {
        await saves.flush();
        setUsage(await window.workspace.clearHistory());
        await onReload();
        notify(t("История изменений очищена"));
      });
    },
    clearCache: async () => {
      if (
        !(await confirm(
          t("Очистить кэш?"),
          t(
            "Превью будут созданы заново из оригиналов, копии файлов для открытия в других программах удалятся. Ваши данные не изменятся.",
          ),
          t("Очистить кэш"),
        ))
      )
        return;
      await task(t("Очистка…"), async () => {
        await saves.flush();
        setUsage(await window.workspace.clearCache());
        notify(t("Кэш очищен"));
      });
    },
    deleteBackups: async (names: string[]) => {
      if (
        !names.length ||
        !(await confirm(
          t("Удалить выбранные копии?"),
          t("Копий: {0}. Удалённую копию нельзя вернуть.", {
            "0": String(names.length),
          }),
          t("Удалить"),
        ))
      )
        return false;
      let done = false;
      await task(t("Удаляем копии…"), async () => {
        setUsage(await window.workspace.deleteBackups(names));
        notify(t("Копии удалены"));
        done = true;
      });
      return done;
    },
    backup: () =>
      task(t("Сохраняем копию…"), async () => {
        await saves.flush();
        const result = await window.workspace.backup();
        if (result) {
          notify(t("Резервная копия сохранена: ") + result);
          await load();
        }
      }),
    restore: () =>
      task(t("Восстанавливаем…"), async () => {
        await saves.flush();
        if (await window.workspace.restore()) {
          await onReload();
          notify(t("Данные восстановлены из копии"));
          await load();
        }
      }),
  };
}
export type StorageActions = ReturnType<typeof useStorageActions>;
