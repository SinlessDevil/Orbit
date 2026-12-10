// Resources main area: the chosen catalog with its three tabs (items, shared
// files, instruction) and the open item on the right.
import { BookOpen, FolderOpen, Plus, RefreshCw } from "lucide-react";
import { WorkspaceTopbar } from "../../../app/presentation/WorkspaceTopbar";
import { SectionLoading } from "../../../app/presentation/SectionLoading";
import { useResourcesModel } from "../presentation/ResourcesProvider";
import type { ResourceTab } from "../presentation/resourceSelectors";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { ResourceItemsTab } from "./ResourceItemsTab";
import { ResourceSharedFiles } from "./ResourceSharedFiles";
import { ResourceInstruction } from "./ResourceInstruction";
import { ResourceDetail } from "./ResourceDetail";
import { ResourceEditor } from "./ResourceEditor";
import "./resources.css";

/** Reads the library folder again: items laid out outside Orbit appear. */
function RefreshButton() {
  const vm = useResourcesModel(),
    t = useTranslator();
  return (
    <button
      type="button"
      className="quiet-button"
      title={t("Перечитать папку библиотеки: ресурсы, добавленные вне Orbit")}
      disabled={vm.pending > 0}
      onClick={() => void vm.actions.reload()}
    >
      <RefreshCw size={15} />
      {t("Обновить")}
    </button>
  );
}

const TABS: { value: ResourceTab; label: string }[] = [
  { value: "items", label: "Ресурсы" },
  { value: "shared", label: "Общие файлы" },
  { value: "instruction", label: "Инструкция" },
];

function NoCatalogs() {
  const vm = useResourcesModel(),
    t = useTranslator();
  return (
    <div className="resource-empty">
      <BookOpen size={34} />
      <h2>{t("Библиотека пуста")}</h2>
      <p>
        {t(
          "Каталог — это папка в data/library (FX, Модели, Звуки). В нём ресурсы: подпапки с manifest.json, превью и файлами. Создайте каталог здесь или положите готовую папку.",
        )}
      </p>
      <p className="resource-path">{vm.path}</p>
      <div className="resource-actions">
        <button
          type="button"
          className="primary"
          onClick={() => void vm.actions.createCatalog()}
        >
          <Plus size={15} />
          {t("Новый каталог")}
        </button>
        <button
          type="button"
          className="quiet-button"
          onClick={() => void vm.actions.revealLibrary()}
        >
          <FolderOpen size={15} />
          {t("Папка библиотеки")}
        </button>
        <RefreshButton />
      </div>
    </div>
  );
}

export function ResourcesWorkspace() {
  const vm = useResourcesModel(),
    t = useTranslator();
  const c = vm.catalog,
    editor = vm.editor;
  const counts: Record<ResourceTab, number | null> = {
    items: c?.items.length ?? 0,
    shared: c?.shared.length ?? 0,
    instruction: null,
  };
  return (
    <>
      <WorkspaceTopbar
        icon={<BookOpen size={16} />}
        section={t("Ресурсы")}
        item={c?.title}
        pending={vm.pending}
      />
      {!vm.loaded ? (
        <SectionLoading
          label={t("Открываем библиотеку…")}
          error={vm.error}
          onRetry={() => void vm.actions.reload()}
        />
      ) : !c ? (
        <NoCatalogs />
      ) : (
        <div className="resources-workspace">
          <div className="resources-scroll">
            <div className="resource-head">
              <div>
                <h1>{c.title}</h1>
                <p>
                  {t("Ресурсов: {0} · общих файлов: {1}", {
                    "0": c.items.length,
                    "1": c.shared.length,
                  })}
                  <code>{"data/library/" + c.id}</code>
                </p>
              </div>
              <div className="resource-actions">
                <RefreshButton />
                <button
                  type="button"
                  className="quiet-button"
                  onClick={() => void vm.actions.reveal()}
                >
                  <FolderOpen size={15} />
                  {t("Показать в папке")}
                </button>
                <button
                  type="button"
                  className="primary"
                  onClick={() => vm.setEditor({ kind: "new" })}
                >
                  <Plus size={15} />
                  {t("Новый ресурс")}
                </button>
              </div>
            </div>
            {c.problems.length > 0 && (
              <details className="resource-problems">
                <summary>
                  {t("Не прочитано папок: {0}", { "0": c.problems.length })}
                </summary>
                <ul>
                  {c.problems.map((p) => (
                    <li key={p.folder}>
                      <code>{p.folder}</code> — {p.reason}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="resource-tabs" role="tablist">
              {TABS.map((tab) => (
                <button
                  type="button"
                  role="tab"
                  key={tab.value}
                  aria-selected={vm.tab === tab.value}
                  onClick={() => vm.setTab(tab.value)}
                >
                  {t(tab.label)}
                  {counts[tab.value] !== null && (
                    <span>{counts[tab.value]}</span>
                  )}
                </button>
              ))}
            </div>
            {vm.tab === "items" ? (
              <ResourceItemsTab />
            ) : vm.tab === "shared" ? (
              <ResourceSharedFiles catalog={c} />
            ) : (
              <ResourceInstruction />
            )}
          </div>
          {vm.openItem && vm.tab === "items" && (
            <ResourceDetail key={vm.openItem.id} item={vm.openItem} />
          )}
        </div>
      )}
      {editor && (
        <ResourceEditor
          item={
            editor.kind === "edit"
              ? c?.items.find((i) => i.id === editor.itemId)
              : undefined
          }
          onClose={() => vm.setEditor(null)}
        />
      )}
    </>
  );
}
