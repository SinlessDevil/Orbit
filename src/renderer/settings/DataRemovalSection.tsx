// Settings, "Delete data": per section, its archive for good or all of its
// data. Every removal first saves a backup (useStorageActions asks and
// reports where it went); this view only lists the sections and the actions.
import type { DataSection } from "../../platform/files/contracts";
import { useTranslator } from "../../platform/localization/presentation/LanguageProvider";
import type { StorageActions } from "../../app/presentation/useStorageActions";

const SECTIONS: [DataSection, string][] = [
  ["tasks", "Задачи"],
  ["notes", "Заметки"],
  ["worlds", "Миры"],
  ["design", "Дизайн"],
];

export function DataRemovalSection({ storage }: { storage: StorageActions }) {
  const t = useTranslator();
  const { usage, busy } = storage;
  if (!usage) return null;
  return (
    <div className="settings-section data-removal">
      <h3>{t("Удаление данных")}</h3>
      <p className="muted">
        {t(
          "Перед любым удалением приложение сохраняет копию в папке backups — из неё всё можно восстановить.",
        )}
      </p>
      <div className="data-rows">
        {SECTIONS.map(([section, label]) => {
          const items = usage.archive.items[section];
          const name = t(label);
          return (
            <div className="removal-row" key={section}>
              <div className="data-row-text">
                <span>{name}</span>
                <small>
                  {t("В архиве и корзине: {0}", { "0": String(items) })}
                </small>
              </div>
              <button
                type="button"
                disabled={!!busy || !items}
                aria-label={t("Очистить архив") + ": " + name}
                onClick={() => void storage.purgeArchive(section, items)}
              >
                {t("Очистить архив")}
              </button>
              <button
                type="button"
                className="danger-text"
                disabled={!!busy}
                aria-label={t("Удалить всё…") + ": " + name}
                onClick={() => void storage.clearSection(section)}
              >
                {t("Удалить всё…")}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
