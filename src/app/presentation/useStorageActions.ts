// Controller of the Settings panel's data part: the data folder by category
// (main data, archive and trash, history, unused files, cache, backups), and
// one operation at a time: clear history, clear the cache, remove unused
// files, delete chosen backups, back up and restore. Every write waits for
// pending saves first and asks for confirmation where data goes away; errors
// become notifications. The panel only renders this state and calls these.
import { useCallback, useEffect, useState } from "react";
import type { DataSection, DataUsage } from "../../platform/files/contracts";
import type { RemovalResult } from "../../shared/shell";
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
      window.shell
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
  const sectionName = (section: DataSection) =>
    t(
      { tasks: "Задачи", notes: "Заметки", worlds: "Миры", design: "Дизайн" }[
        section
      ],
    );
  /** Saves pending edits, removes, then shows where the backup went. */
  const remove = (run: () => Promise<RemovalResult>) =>
    task(t("Удаляем…"), async () => {
      await saves.flush();
      const result = await run();
      setUsage(result.usage);
      await onReload();
      notify(t("Удалено. Копия до удаления: {0}", { "0": result.backup }));
    });
  return {
    usage,
    busy,
    openDataFolder: () =>
      void window.shell.openDataFolder().catch((e) => notify(String(e))),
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
        await window.shell.cleanStorage();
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
        setUsage(await window.shell.clearHistory());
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
        setUsage(await window.shell.clearCache());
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
        setUsage(await window.shell.deleteBackups(names));
        notify(t("Копии удалены"));
        done = true;
      });
      return done;
    },
    /** Archived (and trashed) items of one section for good. */
    purgeArchive: async (section: DataSection, items: number) => {
      const name = sectionName(section);
      if (
        !(await confirm(
          t("Удалить архив раздела «{0}» навсегда?", { "0": name }),
          t(
            "Объектов: {0}. Перед удалением приложение сохранит копию в папке backups — из неё всё можно восстановить.",
            { "0": String(items) },
          ),
          t("Удалить навсегда"),
        ))
      )
        return;
      await remove(() => window.shell.purgeArchive([section]));
    },
    /** All data of one section; the user types the section's name. */
    clearSection: async (section: DataSection) => {
      const name = sectionName(section);
      const typed = await ask({
        title: t("Удалить все данные раздела «{0}»?", { "0": name }),
        description: t(
          "Будут удалены все объекты раздела, включая архив и шаблоны. Другие разделы и настройки не изменятся. Перед удалением приложение сохранит копию в папке backups.",
        ),
        label: t("Введите «{0}», чтобы подтвердить", { "0": name }),
        initial: "",
        submit: t("Удалить всё"),
        danger: true,
      });
      if (typed === null) return;
      if (typed.trim().toLocaleLowerCase() !== name.toLocaleLowerCase())
        return notify(t("Название не совпало — ничего не удалено."));
      await remove(() => window.shell.clearSection(section));
    },
    backup: () =>
      task(t("Сохраняем копию…"), async () => {
        await saves.flush();
        const result = await window.shell.backup();
        if (result) {
          notify(t("Резервная копия сохранена: ") + result);
          await load();
        }
      }),
    restore: () =>
      task(t("Восстанавливаем…"), async () => {
        await saves.flush();
        if (await window.shell.restore()) {
          await onReload();
          notify(t("Данные восстановлены из копии"));
          await load();
        }
      }),
  };
}
export type StorageActions = ReturnType<typeof useStorageActions>;
