// Design navigation in the shared sidebar: all designs, archive and trash.
import { Archive, PenTool, Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useDesignModel } from "../presentation/DesignProvider";
import type { DesignView } from "../presentation/designSelectors";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";

const items: { view: DesignView; label: string; icon: ReactNode }[] = [
  { view: "all", label: "Все макеты", icon: <PenTool size={15} /> },
  { view: "archive", label: "Архив макетов", icon: <Archive size={15} /> },
  { view: "trash", label: "Корзина", icon: <Trash2 size={15} /> },
];

export function DesignSidebar() {
  const vm = useDesignModel(),
    t = useTranslator();
  return (
    <>
      <div className="sidebar-section-label">
        <span>{t("ДИЗАЙН")}</span>
        <button
          type="button"
          className="icon-button"
          aria-label={t("Новый макет")}
          onClick={() => void vm.actions.create()}
        >
          <Plus size={17} />
        </button>
      </div>
      <nav className="board-navigation" aria-label={t("Разделы дизайна")}>
        <div className="nav-section">
          {items.map((item) => (
            <button
              type="button"
              key={item.view}
              className={
                "board-nav-item " + (vm.view === item.view ? "selected" : "")
              }
              aria-current={vm.view === item.view ? "page" : undefined}
              onClick={() => {
                void vm.actions.close();
                vm.setView(item.view);
              }}
            >
              {item.icon}
              <span>{t(item.label)}</span>
              {vm.counts[item.view] > 0 && (
                <span className="design-nav-count">{vm.counts[item.view]}</span>
              )}
            </button>
          ))}
        </div>
      </nav>
      <button
        type="button"
        className="sidebar-add"
        onClick={() => void vm.actions.create()}
      >
        <Plus size={16} />
        {t("Новый макет")}
      </button>
    </>
  );
}
