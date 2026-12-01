import { Archive, RotateCcw } from "lucide-react";
import { Panel } from "../../../app/presentation/Panel";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { useConstellationsModel } from "../presentation/ConstellationsProvider";

export function ConstellationsArchivePanel({
  onClose,
}: {
  onClose: () => void;
}) {
  const vm = useConstellationsModel();
  const t = useTranslator();
  return (
    <Panel title={t("Архив")} onClose={onClose}>
      <div className="entity-list">
        {vm.archivedSpaces.length
          ? vm.archivedSpaces.map((space) => (
              <div className="entity-row" key={space.id}>
                <Archive size={16} />
                <span className="entity-title">{space.title}</span>
                <button
                  type="button"
                  aria-label={t("Восстановить ") + space.title}
                  onClick={() => void vm.actions.restoreSpace(space.id)}
                >
                  <RotateCcw size={14} />
                  {t("Восстановить")}
                </button>
              </div>
            ))
          : null}
      </div>
      {!vm.archivedSpaces.length && (
        <div className="panel-empty">
          <Archive size={30} />
          <h3>{t("Архив пуст")}</h3>
          <p>{t("Здесь можно восстановить сохранённые объекты.")}</p>
        </div>
      )}
    </Panel>
  );
}
