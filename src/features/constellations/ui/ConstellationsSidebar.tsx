import {
  Archive,
  ChevronRight,
  Orbit,
  Plus,
  RotateCcw,
  Star,
} from "lucide-react";
import { useConstellationsModel } from "../presentation/ConstellationsProvider";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
export function ConstellationsSidebar() {
  const vm = useConstellationsModel(),
    t = useTranslator();
  return (
    <>
      <div className="sidebar-section-label">
        <span>{t("ПРОСТРАНСТВА ИДЕЙ")}</span>
        <button
          type="button"
          className="icon-button"
          aria-label={t("Создать пространство")}
          onClick={() => void vm.actions.createSpace()}
        >
          <Plus size={17} />
        </button>
      </div>
      <nav className="board-navigation" aria-label={t("Пространства идей")}>
        {vm.data.spaces
          .filter((s) => !s.archived)
          .sort((a, b) => Number(b.favorite) - Number(a.favorite))
          .map((s) => (
            <button
              type="button"
              key={s.id}
              className={
                "board-nav-item " + (vm.space?.id === s.id ? "selected" : "")
              }
              onClick={() => void vm.actions.changeSpace(s.id)}
            >
              <Orbit size={15} />
              <span>{s.title}</span>
              {s.favorite && <Star size={12} className="nav-star" />}
            </button>
          ))}
      </nav>
      <button
        type="button"
        className="sidebar-add"
        onClick={() => void vm.actions.createSpace()}
      >
        <Plus size={16} />
        {t("Новое пространство")}
      </button>
      <div className="const-space-archive">
        <button
          type="button"
          onClick={() => vm.setArchiveOpen(!vm.archiveOpen)}
        >
          <Archive size={14} />
          {t("Архив пространств")}
          <ChevronRight size={13} />
        </button>
        {vm.archiveOpen && (
          <div>
            {vm.data.spaces.filter((s) => s.archived).length ? (
              vm.data.spaces
                .filter((s) => s.archived)
                .map((s) => (
                  <div className="const-archive-row" key={s.id}>
                    <span>{s.title}</span>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={t("Восстановить ") + s.title}
                      onClick={() => void vm.actions.restoreSpace(s.id)}
                    >
                      <RotateCcw size={14} />
                    </button>
                  </div>
                ))
            ) : (
              <p>{t("Архив пуст")}</p>
            )}
          </div>
        )}
      </div>
    </>
  );
}
