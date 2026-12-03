// Settings panel: language, startup, data on disk by category with cleanup,
// and backups. Storage state and operations come from useStorageActions.
import { useTranslator as useT } from "../platform/localization/presentation/LanguageProvider";
import { LanguageSelect } from "./i18n";
import { Download, Upload } from "lucide-react";
import { useWorkspace } from "../features/tasks/presentation/TasksContext";
import { Panel } from "../app/presentation/Panel";
import { useStorageActions } from "../app/presentation/useStorageActions";
import { DataUsageSection } from "./settings/DataUsageSection";
import { BackupList } from "./settings/BackupList";
import { DataRemovalSection } from "./settings/DataRemovalSection";
import { AgentAccessSection } from "./settings/AgentAccessSection";
export function StoragePanel({
  onClose,
  onRestored,
}: {
  onClose: () => void;
  onRestored: () => Promise<void>;
}) {
  const translateText = useT();
  const { data, act, notify, ask } = useWorkspace();
  const storage = useStorageActions({
    notify,
    ask,
    t: translateText,
    onReload: onRestored,
  });
  const { usage, busy } = storage;
  return (
    <Panel
      title={translateText("Настройки")}
      onClose={onClose}
      canClose={() => !busy}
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
      <AgentAccessSection notify={notify} />
      <div className="settings-section">
        <h3>{translateText("Данные на диске")}</h3>
        <DataUsageSection storage={storage} language={data.settings.language} />
      </div>
      <DataRemovalSection storage={storage} />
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
            onClick={() => void storage.backup()}
          >
            <Download size={16} />
            {translateText("Сохранить копию")}
          </button>
          <button
            type="button"
            disabled={!!busy}
            onClick={() => void storage.restore()}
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
        {usage && (
          <BackupList
            backups={usage.backups}
            language={data.settings.language}
            busy={!!busy}
            onDelete={storage.deleteBackups}
          />
        )}
        {busy && (
          <p className="save-state" role="status">
            {busy}
          </p>
        )}
      </div>
    </Panel>
  );
}
