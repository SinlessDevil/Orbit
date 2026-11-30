import { useSaveCoordinator } from "../app/presentation/SaveCoordinator";
import { useTranslator as useT } from "../platform/localization/presentation/LanguageProvider";
import { LanguageSelect } from "./i18n";
import { useEffect, useState } from "react";
import { FolderOpen, Download, Upload, Trash2 } from "lucide-react";
import { formatBytes as bytes } from "../platform/localization/format";
import { useWorkspace } from "../features/tasks/presentation/TasksContext";
import type { StorageStats } from "../shared/types";
import { Panel } from "../app/presentation/Panel";
export function StoragePanel({
  onClose,
  onRestored,
}: {
  onClose: () => void;
  onRestored: () => Promise<void>;
}) {
  const translateText = useT();
  const { data, act, notify, ask } = useWorkspace();
  const saves = useSaveCoordinator();
  const [stats, setStats] = useState<StorageStats | null>(null),
    [busy, setBusy] = useState("");
  const load = () =>
    window.workspace
      .storage()
      .then(setStats)
      .catch((e) => notify(String(e)));
  useEffect(() => {
    void load();
  }, []);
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
  return (
    <Panel
      title={translateText("Настройки и хранилище")}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="settings-section">
        <h3>{translateText("Язык интерфейса")}</h3>
        <LanguageSelect />
      </div>
      <div className="settings-section">
        <h3>{translateText("Запуск приложения")}</h3>
        <label className="setting-check">
          <input
            type="checkbox"
            checked={data.settings.showWelcome}
            onChange={(e) =>
              void act("settings.update", { showWelcome: e.target.checked })
            }
          />
          {translateText("Показывать приветственный экран")}
        </label>
      </div>
      <div className="settings-section">
        <h3>{translateText("Данные на диске")}</h3>
        {stats ? (
          <>
            <div className="storage-total">
              <strong>{bytes(stats.total, data.settings.language)}</strong>
              <span>{translateText("занимают данные приложения")}</span>
            </div>
            <div className="storage-rows">
              {[
                [translateText("База и тексты"), stats.database],
                [translateText("Оригиналы вложений"), stats.attachments],
                [translateText("Превью изображений"), stats.previews],
                [translateText("Служебные данные"), stats.runtime],
                [
                  translateText("Резервные копии в папке данных"),
                  stats.backups,
                ],
              ].map(([name, n]) => (
                <div key={String(name)}>
                  <span>{name}</span>
                  <span>{bytes(Number(n), data.settings.language)}</span>
                </div>
              ))}
            </div>
            <p className="data-path">{stats.dataPath}</p>
            <button
              type="button"
              disabled={!!busy}
              onClick={() =>
                void window.workspace
                  .openDataFolder()
                  .catch((e) => notify(String(e)))
              }
            >
              <FolderOpen size={16} />
              {translateText("Открыть папку данных")}
            </button>
            <div className="storage-unused">
              <span>
                {stats.unusedCount
                  ? translateText("{0} неиспользуемых вложений", {
                      "0": bytes(stats.unused, data.settings.language),
                    })
                  : translateText("Неиспользуемых вложений нет")}
              </span>
              <button
                type="button"
                disabled={!!busy || !stats.unusedCount}
                onClick={async () => {
                  if (
                    await ask({
                      title: translateText("Очистить неиспользуемые вложения?"),
                      confirm: true,
                      description: translateText(
                        "Будут удалены только файлы, которые не используются в задачах и созвездиях, включая архив и шаблоны.",
                      ),
                      submit: translateText("Очистить"),
                    })
                  )
                    void task(translateText("Очистка\u2026"), async () => {
                      await saves.flush();
                      setStats(await window.workspace.cleanStorage());
                      notify(translateText("Неиспользуемые файлы удалены"));
                    });
                }}
              >
                <Trash2 size={14} />
                {translateText("Очистить")}
              </button>
            </div>
          </>
        ) : (
          <p className="muted">{translateText("Подсчитываем размер\u2026")}</p>
        )}
      </div>
      <div className="settings-section">
        <h3>{translateText("Резервные копии")}</h3>
        <p className="muted">
          {translateText(
            "Полная копия досок, текстов и оригиналов вложений в одном ZIP-архиве.",
          )}
        </p>
        <div className="settings-actions">
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              void task(translateText("Сохраняем копию\u2026"), async () => {
                await saves.flush();
                const result = await window.workspace.backup();
                if (result) {
                  notify(translateText("Резервная копия сохранена: ") + result);
                  await load();
                }
              })
            }
          >
            <Download size={16} />
            {translateText("Сохранить копию")}
          </button>
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              void task(translateText("Восстанавливаем\u2026"), async () => {
                await saves.flush();
                if (await window.workspace.restore()) {
                  await onRestored();
                  notify(translateText("Данные восстановлены из копии"));
                  await load();
                }
              })
            }
          >
            <Upload size={16} />
            {translateText("Восстановить")}
          </button>
        </div>
        <p className="muted">
          {translateText(
            "Перед восстановлением автоматически сохраняется копия текущих данных.",
          )}
        </p>
        {busy && (
          <p className="save-state" role="status">
            {busy}
          </p>
        )}
      </div>
    </Panel>
  );
}
