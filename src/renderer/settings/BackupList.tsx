// Settings, backups in the data folder: choose copies and delete them (with
// confirmation in useStorageActions). Copies saved elsewhere are not listed.
import { useState } from "react";
import { Trash2 } from "lucide-react";
import type { BackupFile } from "../../platform/files/contracts";
import {
  formatBytes,
  formatTimestamp,
} from "../../platform/localization/format";
import { useTranslator } from "../../platform/localization/presentation/LanguageProvider";
import type { Language } from "../../shared/i18n";

export function BackupList({
  backups,
  language,
  busy,
  onDelete,
}: {
  backups: BackupFile[];
  language: Language;
  busy: boolean;
  /** Resolves true once the chosen copies are deleted. */
  onDelete: (names: string[]) => Promise<boolean>;
}) {
  const t = useTranslator();
  const [chosen, setChosen] = useState<string[]>([]);
  const present = chosen.filter((name) => backups.some((b) => b.name === name));
  if (!backups.length)
    return <p className="muted">{t("В папке данных копий нет.")}</p>;
  const toggle = (name: string, on: boolean) =>
    setChosen((list) =>
      on ? [...list, name] : list.filter((n) => n !== name),
    );
  return (
    <div className="backup-list">
      <ul aria-label={t("Копии в папке данных")}>
        {backups.map((b) => (
          <li key={b.name}>
            <label className="setting-check">
              <input
                type="checkbox"
                checked={present.includes(b.name)}
                onChange={(e) => toggle(b.name, e.target.checked)}
              />
              <span className="backup-name">{b.name}</span>
            </label>
            <span className="backup-meta">
              {formatTimestamp(b.modifiedAt, language)} ·{" "}
              {formatBytes(b.size, language)}
            </span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={busy || !present.length}
        onClick={() =>
          void onDelete(present).then((done) => done && setChosen([]))
        }
      >
        <Trash2 size={14} />
        {t("Удалить выбранные")}
      </button>
    </div>
  );
}
