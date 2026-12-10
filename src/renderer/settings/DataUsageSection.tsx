// Settings, "Data on disk": the data folder by category with what each one
// holds and, where it is safe, its own cleanup. State and actions come from
// useStorageActions; this view only renders them.
import { FolderOpen, Trash2 } from "lucide-react";
import type { DataSection, DataUsage } from "../../platform/files/contracts";
import { formatBytes } from "../../platform/localization/format";
import { useTranslator } from "../../platform/localization/presentation/LanguageProvider";
import type { StorageActions } from "../../app/presentation/useStorageActions";
import type { Language } from "../../shared/i18n";

const sum = (counts: Record<DataSection, number>) =>
  Object.values(counts).reduce((a, b) => a + b, 0);

function Row({
  name,
  detail,
  bytes,
  action,
}: {
  name: string;
  detail: string;
  bytes: string;
  action?: { label: string; disabled: boolean; run: () => void };
}) {
  return (
    <div className="data-row">
      <div className="data-row-text">
        <span>{name}</span>
        <small>{detail}</small>
      </div>
      <span className="data-row-size">{bytes}</span>
      {action ? (
        <button
          type="button"
          disabled={action.disabled}
          aria-label={action.label + ": " + name}
          onClick={action.run}
        >
          <Trash2 size={14} />
          {action.label}
        </button>
      ) : (
        <span className="data-row-action" />
      )}
    </div>
  );
}

export function DataUsageSection({
  storage,
  language,
}: {
  storage: StorageActions;
  language: Language;
}) {
  const t = useTranslator();
  const { usage, busy } = storage;
  if (!usage) return <p className="muted">{t("Подсчитываем размер…")}</p>;
  const bytes = (n: number) => formatBytes(n, language);
  const count = (n: number) => String(n);
  const u: DataUsage = usage;
  const backups = u.backups.reduce((s, b) => s + b.size, 0);
  const clear = t("Очистить");
  return (
    <>
      <div className="storage-total">
        <strong>{bytes(u.total)}</strong>
        <span>{t("занимают данные приложения")}</span>
      </div>
      <div className="data-rows">
        <Row
          name={t("Основные данные")}
          detail={t("База и тексты: {0}; файлов в работе: {1}", {
            "0": bytes(u.database),
            "1": count(u.main.count),
          })}
          bytes={bytes(u.main.bytes)}
        />
        <Row
          name={t("Архив и корзина")}
          detail={t(
            "Объектов: {0}. Удаляются навсегда в разделе «Удаление данных» ниже или в архиве своего раздела",
            { "0": count(sum(u.archive.items)) },
          )}
          bytes={bytes(u.archive.bytes)}
        />
        <Row
          name={t("История изменений")}
          detail={t(
            "События карточек: {0}, версии заметок: {1}, сохранения макетов: {2}",
            {
              "0": count(u.history.entries.tasks),
              "1": count(u.history.entries.notes),
              "2": count(u.history.entries.design),
            },
          )}
          bytes={bytes(u.history.bytes)}
          action={{
            label: clear,
            disabled: !!busy || !sum(u.history.entries),
            run: () => void storage.clearHistory(),
          }}
        />
        <Row
          name={t("Неиспользуемые файлы")}
          detail={t("Файлов: {0}. На них ничего не ссылается", {
            "0": count(u.unused.count),
          })}
          bytes={bytes(u.unused.bytes)}
          action={{
            label: clear,
            disabled: !!busy || !u.unused.count,
            run: () => void storage.cleanUnused(),
          }}
        />
        <Row
          name={t("Кэш")}
          detail={t("Превью и копии для открытия; создаются заново")}
          bytes={bytes(u.cache.previews + u.cache.opened)}
          action={{
            label: clear,
            disabled: !!busy || !(u.cache.previews + u.cache.opened),
            run: () => void storage.clearCache(),
          }}
        />
        <Row
          name={t("Библиотека ресурсов")}
          detail={t(
            "Папки каталогов в data/library; не входят в резервные копии",
          )}
          bytes={bytes(u.library)}
        />
        <Row
          name={t("Служебные данные")}
          detail={t("Файлы Electron и журнал ошибок")}
          bytes={bytes(u.runtime)}
        />
        <Row
          name={t("Резервные копии в папке данных")}
          detail={t("Копий: {0}. Список — в разделе ниже", {
            "0": count(u.backups.length),
          })}
          bytes={bytes(backups)}
        />
      </div>
      <p className="data-path">{u.dataPath}</p>
      <button type="button" disabled={!!busy} onClick={storage.openDataFolder}>
        <FolderOpen size={16} />
        {t("Открыть папку данных")}
      </button>
    </>
  );
}
