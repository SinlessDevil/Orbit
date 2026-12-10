// "New resource" and "Edit resource": the item's fields, the folder of its
// files (new only) and its preview and poster, chosen in main's file dialog.
import { useState, type FormEvent } from "react";
import { FolderOpen, ImagePlus } from "lucide-react";
import { Panel } from "../../../app/presentation/Panel";
import { Select } from "../../../app/presentation/Select";
import type { PickedSource, PickKind, ListedResourceItem } from "../contracts";
import { useResourcesModel } from "../presentation/ResourcesProvider";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";

const PIPELINES = ["", "URP", "Built-in", "HDRP"];
type Repeat = "" | "loop" | "once";

function PickButton({
  kind,
  label,
  current,
  picked,
  onPick,
}: {
  kind: PickKind;
  label: string;
  /** What the item has now (edit), shown until something new is picked. */
  current?: string;
  picked: PickedSource | null;
  onPick: (source: PickedSource) => void;
}) {
  const vm = useResourcesModel(),
    t = useTranslator();
  return (
    <div className="resource-pick">
      <span>{label}</span>
      <button
        type="button"
        className="quiet-button"
        onClick={async () => {
          const source = await vm.actions.pick(kind);
          if (source) onPick(source);
        }}
      >
        {kind === "assets" ? <FolderOpen size={15} /> : <ImagePlus size={15} />}
        {picked ? t("Заменить") : t("Выбрать…")}
      </button>
      <em>{picked?.name ?? current ?? t("не выбрано")}</em>
    </div>
  );
}

export function ResourceEditor({
  item,
  onClose,
}: {
  /** The item to edit; a new item when absent. */
  item?: ListedResourceItem;
  onClose: () => void;
}) {
  const vm = useResourcesModel(),
    t = useTranslator();
  const [name, setName] = useState(item?.name ?? ""),
    [pack, setPack] = useState(item?.pack ?? ""),
    [pipeline, setPipeline] = useState(item?.pipeline ?? ""),
    [duration, setDuration] = useState(
      item?.duration !== undefined ? String(item.duration) : "",
    ),
    [repeat, setRepeat] = useState<Repeat>(
      item?.loop === undefined ? "" : item.loop ? "loop" : "once",
    ),
    [ui, setUi] = useState(item?.ui ?? false),
    [script, setScript] = useState(item?.movesByScript ?? false),
    [tags, setTags] = useState(""),
    [assets, setAssets] = useState<PickedSource | null>(null),
    [preview, setPreview] = useState<PickedSource | null>(null),
    [poster, setPoster] = useState<PickedSource | null>(null),
    [busy, setBusy] = useState(false);
  const seconds = duration.trim() ? Number(duration.replace(",", ".")) : null;
  const valid =
    name.trim().length > 0 &&
    (seconds === null || (Number.isFinite(seconds) && seconds >= 0));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    const fields = {
      name: name.trim(),
      pack: pack.trim(),
      pipeline,
      duration: seconds,
      loop: repeat === "" ? null : repeat === "loop",
      ui,
      movesByScript: script,
    };
    const ok = item
      ? await vm.actions.editItem(item, fields, {
          preview: preview?.token,
          poster: poster?.token,
        })
      : await vm.actions.createItem({
          ...fields,
          tags: tags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean),
          assets: assets?.token,
          preview: preview?.token,
          poster: poster?.token,
        });
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Panel
      title={item ? t("Изменить ресурс") : t("Новый ресурс")}
      onClose={onClose}
      canClose={() => !busy}
    >
      <form className="resource-editor" onSubmit={submit}>
        <label>
          <span>{t("Название")}</span>
          <input
            value={name}
            maxLength={200}
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          <span>{t("Пак")}</span>
          <input
            value={pack}
            maxLength={200}
            placeholder={t("например, Cartoon FX")}
            onChange={(e) => setPack(e.target.value)}
          />
        </label>
        <div className="resource-editor-row">
          <div className="resource-editor-field">
            <span>{t("Пайплайн")}</span>
            <Select
              label={t("Пайплайн")}
              value={pipeline}
              options={PIPELINES.map((p) => ({
                value: p,
                label: p || t("Не указан"),
              }))}
              onChange={setPipeline}
            />
          </div>
          <div className="resource-editor-field">
            <span>{t("Повтор")}</span>
            <Select
              label={t("Повтор")}
              value={repeat}
              options={[
                { value: "", label: t("Не указан") },
                { value: "loop", label: t("Луп") },
                { value: "once", label: t("Разовый") },
              ]}
              onChange={(v) => setRepeat(v as Repeat)}
            />
          </div>
          <label>
            <span>{t("Длительность, с")}</span>
            <input
              inputMode="decimal"
              value={duration}
              aria-invalid={!valid && duration.trim() !== ""}
              onChange={(e) => setDuration(e.target.value)}
            />
          </label>
        </div>
        <label className="resource-editor-check">
          <input
            type="checkbox"
            checked={ui}
            onChange={(e) => setUi(e.target.checked)}
          />
          {t("Для UI (Canvas)")}
        </label>
        <label className="resource-editor-check">
          <input
            type="checkbox"
            checked={script}
            onChange={(e) => setScript(e.target.checked)}
          />
          {t("Двигается скриптом")}
        </label>
        {!item && (
          <label>
            <span>{t("Теги через запятую")}</span>
            <input
              value={tags}
              placeholder={t("огонь, взрыв")}
              onChange={(e) => setTags(e.target.value)}
            />
          </label>
        )}
        {!item && (
          <PickButton
            kind="assets"
            label={t("Файлы ресурса")}
            picked={assets}
            onPick={setAssets}
          />
        )}
        <PickButton
          kind="preview"
          label={t("Превью: GIF, видео или картинка")}
          current={item?.preview ? t("есть") : undefined}
          picked={preview}
          onPick={setPreview}
        />
        <PickButton
          kind="poster"
          label={t("Кадр для сетки")}
          current={item?.poster ? t("есть") : undefined}
          picked={poster}
          onPick={setPoster}
        />
        {!item && (
          <p className="resource-hint">
            {t(
              "Содержимое папки копируется в каталог вместе с .meta, а манифест со списком файлов и их GUID пишется сам. Исходная папка не меняется.",
            )}
          </p>
        )}
        <div className="resource-editor-actions">
          <button type="button" className="quiet-button" onClick={onClose}>
            {t("Отмена")}
          </button>
          <button type="submit" className="primary" disabled={!valid || busy}>
            {item ? t("Сохранить") : t("Добавить")}
          </button>
        </div>
      </form>
    </Panel>
  );
}
