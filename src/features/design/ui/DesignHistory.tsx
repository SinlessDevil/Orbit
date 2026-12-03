// Save history of the open design: earlier files kept while it was edited (at
// most one every 10 minutes). "Restore" brings one back; the current file is
// kept in the history first, so a restore can be undone.
import { useEffect, useState } from "react";
import { History, PenTool, RotateCcw, X } from "lucide-react";
import type { DesignDocument, DesignVersion } from "../contracts";
import { useDesignModel } from "../presentation/DesignProvider";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import {
  formatBytes,
  formatTimestamp,
} from "../../../platform/localization/format";
import { mediaUrl } from "../../../platform/files/presentation/media";

export function DesignHistory({
  document: doc,
  onRestored,
  onClose,
}: {
  document: DesignDocument;
  onRestored: () => void;
  onClose: () => void;
}) {
  const vm = useDesignModel(),
    t = useTranslator(),
    language = useLanguage();
  const [versions, setVersions] = useState<DesignVersion[] | null>(null),
    [busy, setBusy] = useState(false);
  // Reload when the file changes: a save may have kept a new version.
  useEffect(() => {
    let alive = true;
    void vm.actions.loadVersions(doc.id).then((v) => {
      if (alive) setVersions(v);
    });
    return () => {
      alive = false;
    };
  }, [doc.id, doc.fileHash]);
  return (
    <aside className="design-history" aria-label={t("История сохранений")}>
      <header>
        <h3>
          <History size={15} />
          {t("История сохранений")}
        </h3>
        <button
          type="button"
          className="icon-button"
          aria-label={t("Закрыть историю")}
          onClick={onClose}
        >
          <X size={15} />
        </button>
      </header>
      {versions === null ? null : versions.length === 0 ? (
        <p className="design-history-hint">
          {t(
            "Пока пусто. Прошлые версии сохраняются сами, пока вы работаете с макетом, — не чаще раза в 10 минут.",
          )}
        </p>
      ) : (
        <ul>
          {versions.map((v) => (
            <li key={v.id}>
              <div className="design-history-thumb" aria-hidden="true">
                {v.hasPreview ? (
                  <img src={mediaUrl(v.fileHash)} alt="" />
                ) : (
                  <PenTool size={20} strokeWidth={1.3} />
                )}
              </div>
              <div className="design-history-info">
                <strong>{formatTimestamp(v.createdAt, language)}</strong>
                <span>{formatBytes(v.size, language)}</span>
              </div>
              <button
                type="button"
                className="quiet-button"
                disabled={busy}
                aria-label={t("Вернуть версию от {date}", {
                  date: formatTimestamp(v.createdAt, language),
                })}
                onClick={async () => {
                  setBusy(true);
                  const restored = await vm.actions.restoreVersion(
                    doc.id,
                    v.id,
                  );
                  setBusy(false);
                  if (restored) onRestored();
                }}
              >
                <RotateCcw size={14} />
                {t("Вернуть")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
