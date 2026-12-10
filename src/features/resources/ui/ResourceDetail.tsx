// The open item, on the right: its preview with controls, variants, facts,
// tags and note (written into its manifest.json), its files, and what to do
// with it (copy a request for the agent, open its folder).
import { useEffect, useState } from "react";
import { Copy, FolderOpen, Pencil, X } from "lucide-react";
import type { ListedResourceItem } from "../contracts";
import { useResourcesModel } from "../presentation/ResourcesProvider";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import { formatBytes } from "../../../platform/localization/format";
import { ResourcePlayer } from "./ResourcePlayer";
import { secondsText } from "./ResourceTile";
import { ResourceTagEditor } from "./ResourceTagEditor";

const KIND_LABELS: Record<string, string> = {
  prefab: "Префаб",
  material: "Материал",
  texture: "Текстура",
  mesh: "Меш",
  shader: "Шейдер",
  script: "Скрипт",
  other: "Файл",
};

export function ResourceDetail({ item }: { item: ListedResourceItem }) {
  const vm = useResourcesModel(),
    t = useTranslator(),
    language = useLanguage();
  const [variant, setVariant] = useState(0),
    [note, setNote] = useState(item.note);
  useEffect(() => setVariant(0), [item.id]);
  useEffect(() => setNote(item.note), [item.id, item.note]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A dialog above (the item editor, a prompt) takes Escape for itself.
      if (e.key === "Escape" && !document.querySelector('[aria-modal="true"]'))
        vm.open(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const chosen = item.variants[variant];
  const media = chosen?.preview ?? item.preview,
    poster = chosen?.poster ?? item.poster;
  const facts: [string, string][] = [
    [t("Пайплайн"), item.pipeline ?? "—"],
    [
      t("Длительность"),
      item.duration !== undefined ? secondsText(item.duration, language) : "—",
    ],
    [
      t("Повтор"),
      item.loop === undefined ? "—" : item.loop ? t("Луп") : t("Разовый"),
    ],
    [t("Источник"), item.source ?? "—"],
    [
      t("Файлов"),
      t("{0} · {1} общих", {
        "0": item.fileCount,
        "1": item.sharedFileCount,
      }),
    ],
    [t("Для UI"), item.ui ? t("Да (Canvas)") : t("Нет")],
  ];
  const folder = (vm.catalog?.id ?? "") + "/" + item.id;
  return (
    <aside className="resource-detail" aria-label={item.name}>
      <header className="resource-detail-head">
        <div>
          <h2>{item.name}</h2>
          {item.pack && (
            <p>
              {item.pack}
              {item.packVersion ? " · " + item.packVersion : ""}
            </p>
          )}
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label={t("Изменить ресурс")}
          title={t("Изменить ресурс")}
          onClick={() => vm.setEditor({ kind: "edit", itemId: item.id })}
        >
          <Pencil size={15} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={t("Закрыть")}
          onClick={() => vm.open(null)}
        >
          <X size={16} />
        </button>
      </header>
      <div className="resource-detail-body">
        <ResourcePlayer media={media} poster={poster} />
        {item.variants.length > 0 && (
          <section>
            <h3>{t("Варианты")}</h3>
            <div className="resource-chips">
              {item.variants.map((v, i) => (
                <button
                  type="button"
                  key={v.name + i}
                  className="resource-chip"
                  aria-pressed={i === variant}
                  onClick={() => setVariant(i)}
                >
                  {v.name}
                </button>
              ))}
            </div>
          </section>
        )}
        {item.movesByScript && (
          <p className="resource-warning">
            {t(
              "Двигается скриптом: на превью стоит на месте, в игре летит. Скрипт переносится вместе с эффектом.",
            )}
          </p>
        )}
        <dl className="resource-facts">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <section>
          <h3>{t("Теги")}</h3>
          <ResourceTagEditor item={item} />
        </section>
        <section>
          <h3>
            {t("Состав")}
            <span>{formatBytes(item.size, language)}</span>
          </h3>
          <ul className="resource-files">
            {vm.openFiles === null && <li>{t("Загрузка…")}</li>}
            {vm.openFiles?.map((f) => (
              <li key={(f.shared ? "s:" : "") + f.path}>
                <span className="resource-file-kind">
                  {t(KIND_LABELS[f.kind])}
                </span>
                <span className="resource-file-path" title={f.path}>
                  {f.path}
                </span>
                {f.shared && (
                  <span className="resource-shared">{t("общий")}</span>
                )}
                {f.size !== undefined && (
                  <span className="resource-file-size">
                    {formatBytes(f.size, language)}
                  </span>
                )}
              </li>
            ))}
            {vm.openFiles?.length === 0 && (
              <li>{t("Манифест не перечисляет файлы")}</li>
            )}
          </ul>
        </section>
        <section>
          <h3>{t("Заметка")}</h3>
          <textarea
            className="resource-note"
            value={note}
            maxLength={5000}
            placeholder={t("Например: подходит для удара по боссу")}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => void vm.actions.setNote(item, note)}
          />
        </section>
      </div>
      <footer className="resource-detail-foot">
        <p>{t("Папка: {0}", { "0": folder })}</p>
        <div>
          <button
            type="button"
            className="primary"
            onClick={() => void vm.actions.copyRequest(item)}
          >
            <Copy size={15} />
            {t("Скопировать запрос агенту")}
          </button>
          <button
            type="button"
            className="quiet-button"
            onClick={() => void vm.actions.reveal(item)}
          >
            <FolderOpen size={15} />
            {t("В папке")}
          </button>
        </div>
      </footer>
    </aside>
  );
}
