// Resources navigation in the shared sidebar: the catalogs of the library.
import { Folder, FolderOpen, Plus } from "lucide-react";
import { useResourcesModel } from "../presentation/ResourcesProvider";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";

export function ResourcesSidebar() {
  const vm = useResourcesModel(),
    t = useTranslator();
  return (
    <>
      <div className="sidebar-section-label">
        <span>{t("БИБЛИОТЕКА")}</span>
      </div>
      <nav className="board-navigation" aria-label={t("Каталоги ресурсов")}>
        <div className="nav-section">
          {vm.catalogs.map((c) => (
            <button
              type="button"
              key={c.id}
              className={
                "board-nav-item " + (vm.catalog?.id === c.id ? "selected" : "")
              }
              aria-current={vm.catalog?.id === c.id ? "page" : undefined}
              onClick={() => vm.selectCatalog(c.id)}
            >
              <Folder size={15} />
              <span>{c.title}</span>
              <span className="resources-nav-count">{c.items.length}</span>
            </button>
          ))}
        </div>
      </nav>
      <button
        type="button"
        className="sidebar-add"
        onClick={() => void vm.actions.createCatalog()}
      >
        <Plus size={16} />
        {t("Новый каталог")}
      </button>
      <button
        type="button"
        className="sidebar-add"
        onClick={() => void vm.actions.revealLibrary()}
      >
        <FolderOpen size={16} />
        {t("Папка библиотеки")}
      </button>
    </>
  );
}
