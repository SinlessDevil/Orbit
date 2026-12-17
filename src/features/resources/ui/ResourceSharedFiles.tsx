// The catalog's _Shared folder: each file and how many items list it.
import type { ListedResourceCatalog } from "../contracts";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import { formatBytes } from "../../../platform/localization/format";

export function ResourceSharedFiles({
  catalog,
}: {
  catalog: ListedResourceCatalog;
}) {
  const t = useTranslator(),
    language = useLanguage();
  return (
    <>
      <p className="resource-hint">
        {t(
          "Общие файлы лежат один раз в папке _Shared каталога. Ресурс ссылается на них по GUID; при переносе в проект нужные ему файлы кладутся в _Shared папки эффектов (по умолчанию Assets/FX/_Shared), если их там ещё нет.",
        )}
      </p>
      {catalog.shared.length === 0 ? (
        <p className="resource-hint">{t("Общих файлов нет.")}</p>
      ) : (
        <table className="resource-table">
          <thead>
            <tr>
              <th>{t("Файл")}</th>
              <th>{t("Используют")}</th>
              <th>{t("Размер")}</th>
            </tr>
          </thead>
          <tbody>
            {catalog.shared.map((f) => (
              <tr key={f.path}>
                <td title={f.path}>{f.path}</td>
                <td>{f.usedBy}</td>
                <td>{formatBytes(f.size, language)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
