// Controller of the Settings panel's storage part: disk statistics, opening
// the data folder, cleanup of unused attachments, backup and restore. Every
// write waits for pending saves first; errors become notifications. The
// panel only renders this state and calls these actions.
import { useCallback, useEffect, useState } from "react";
import type { StorageStats } from "../../platform/files/contracts";
import { useSaveCoordinator } from "./SaveCoordinator";
import type { AppInteractions } from "./interactions";

export function useStorageActions({
  notify,
  ask,
  t,
  onRestored,
}: Pick<AppInteractions, "notify" | "ask"> & {
  t: (text: string) => string;
  onRestored: () => Promise<void>;
}) {
  const saves = useSaveCoordinator();
  const [stats, setStats] = useState<StorageStats | null>(null),
    [busy, setBusy] = useState("");
  const load = useCallback(
    () =>
      window.workspace
        .storage()
        .then(setStats)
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
  return {
    stats,
    busy,
    openDataFolder: () =>
      void window.workspace.openDataFolder().catch((e) => notify(String(e))),
    cleanUnused: async () => {
      const confirmed = await ask({
        title: t("Очистить неиспользуемые вложения?"),
        confirm: true,
        description: t(
          "Будут удалены только файлы, которые не используются в задачах, заметках и мирах, включая архив, корзину и шаблоны.",
        ),
        submit: t("Очистить"),
      });
      if (!confirmed) return;
      await task(t("Очистка…"), async () => {
        await saves.flush();
        setStats(await window.workspace.cleanStorage());
        notify(t("Неиспользуемые файлы удалены"));
      });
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
          await onRestored();
          notify(t("Данные восстановлены из копии"));
          await load();
        }
      }),
  };
}
