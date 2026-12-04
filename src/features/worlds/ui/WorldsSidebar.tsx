// Worlds section of the app sidebar. A double click renames a world; the
// right-click menu renames it or marks it favorite.
import { Orbit, Plus, Star } from "lucide-react";
import { useWorldsModel } from "../presentation/WorldsProvider";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { useContextMenu } from "../../../app/presentation/ContextMenu";
export function WorldsSidebar() {
  const vm = useWorldsModel(),
    t = useTranslator(),
    menu = useContextMenu();
  return (
    <>
      <div className="sidebar-section-label">
        <span>{t("МИРЫ")}</span>
        <button
          type="button"
          className="icon-button"
          aria-label={t("Создать мир")}
          onClick={() => void vm.actions.createSpace()}
        >
          <Plus size={17} />
        </button>
      </div>
      <nav className="board-navigation" aria-label={t("Миры")}>
        <div className="nav-section">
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
                onDoubleClick={() => void vm.actions.renameSpace(s)}
                onContextMenu={(e) =>
                  menu.open(e, s.title, [
                    {
                      label: t("Переименовать мир"),
                      onSelect: () => void vm.actions.renameSpace(s),
                    },
                    {
                      label: s.favorite
                        ? t("Убрать мир из избранного")
                        : t("Добавить мир в избранное"),
                      onSelect: () => vm.actions.toggleFavorite(s),
                    },
                  ])
                }
              >
                <Orbit size={15} />
                <span>{s.title}</span>
                {s.favorite && <Star size={12} className="nav-star" />}
              </button>
            ))}
        </div>
      </nav>
      {menu.element}
      <button
        type="button"
        className="sidebar-add"
        onClick={() => void vm.actions.createSpace()}
      >
        <Plus size={16} />
        {t("Новый мир")}
      </button>
    </>
  );
}
