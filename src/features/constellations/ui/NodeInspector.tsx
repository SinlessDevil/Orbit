// Reader/editor panel of the selected idea: title, color, text, and the
// sections from NodeInspectorSections; also the image lightbox and HTML preview.
import { useEffect, useState } from "react";
import { ExternalLink, Maximize2, Minimize2, Trash2, X } from "lucide-react";
import type { IdeaAttachment, NodeColor } from "../contracts";
import type { ConstellationsViewModel } from "../presentation/useConstellations";
import { RichTextEditor } from "../../../platform/editor/ui/RichTextEditor";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import { mediaUrl } from "../../../platform/files/presentation/media";
import { HtmlPreviewDialog } from "../../../platform/preview/ui/HtmlPreviewDialog";
import { planetColors } from "./palette";
import {
  NodeAttachments,
  NodeLinks,
  NodeStructure,
} from "./NodeInspectorSections";
export function NodeInspector({ vm }: { vm: ConstellationsViewModel }) {
  const node = vm.selected!,
    t = useTranslator(),
    language = useLanguage(),
    [title, setTitle] = useState(node.title),
    [viewer, setViewer] = useState<IdeaAttachment | null>(null),
    [preview, setPreview] = useState<IdeaAttachment | null>(null);
  useEffect(() => setTitle(node.title), [node.id]);
  const colorNames: Record<NodeColor, string> = {
    violet: t("Фиолетовый"),
    blue: t("Голубой"),
    mint: t("Мятный"),
    amber: t("Золотой"),
    rose: t("Розовый"),
  };
  return (
    <>
      {preview && (
        <HtmlPreviewDialog
          hash={preview.hash}
          name={preview.name}
          onClose={() => setPreview(null)}
          onOpenExternal={() => void vm.actions.openAttachment(preview.id)}
        />
      )}
      <aside
        className={"const-inspector " + (vm.reading ? "reading" : "")}
        aria-label={t("Содержимое узла")}
        onPaste={(e) => {
          if (
            [...e.clipboardData.items].some((i) => i.type.startsWith("image/"))
          ) {
            e.preventDefault();
            void vm.actions.pasteImage();
          }
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) e.preventDefault();
        }}
        onDrop={(e) => {
          if (e.dataTransfer.files.length) {
            e.preventDefault();
            void vm.actions.dropFiles(Array.from(e.dataTransfer.files));
          }
        }}
      >
        <header>
          <span>{node.parentId ? t("ЗВЕЗДА / ИДЕЯ") : t("ГЛАВНАЯ ИДЕЯ")}</span>
          <div>
            <button
              type="button"
              className="icon-button"
              aria-label={
                vm.reading
                  ? t("Вернуться к космосу")
                  : t("Развернуть для чтения")
              }
              title={
                vm.reading
                  ? t("Вернуться к космосу")
                  : t("Развернуть для чтения")
              }
              onClick={() => vm.setReading(!vm.reading)}
            >
              {vm.reading ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={t("Закрыть узел")}
              onClick={vm.actions.closeReader}
            >
              <X size={19} />
            </button>
          </div>
        </header>
        <div className="const-reader-content">
          <label className="const-title-field">
            <span className="sr-only">{t("Название узла")}</span>
            <textarea
              aria-label={t("Название узла")}
              rows={2}
              maxLength={200}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                vm.actions.changeTitle(e.target.value);
              }}
              onBlur={() => {
                if (!title.trim()) setTitle(node.title);
              }}
            />
          </label>
          <div className="const-color-choices">
            {(Object.keys(planetColors) as NodeColor[]).map((color) => (
              <button
                type="button"
                key={color}
                style={{ background: planetColors[color] }}
                aria-label={colorNames[color]}
                aria-pressed={node.color === color}
                title={colorNames[color]}
                onClick={() => vm.actions.changeColor(color)}
              />
            ))}
            <span>{t("Цвет звезды")}</span>
          </div>
          <RichTextEditor
            sessionKey={node.id}
            document={node.document}
            language={language}
            label={t("Текст идеи")}
            onChange={vm.actions.changeDocument}
            onRequestLink={vm.actions.requestLink}
            onOpenLink={vm.actions.openExternal}
          />
          <NodeAttachments
            vm={vm}
            node={node}
            onView={setViewer}
            onPreview={setPreview}
          />
          <NodeStructure vm={vm} node={node} />
          <NodeLinks vm={vm} node={node} />
          {node.parentId && (
            <div className="const-reader-delete">
              <button
                type="button"
                className="text-button danger-text"
                onClick={() => void vm.actions.removeNode()}
              >
                <Trash2 size={14} />
                {t("Удалить ветку")}
              </button>
            </div>
          )}
        </div>
        {viewer && (
          <div
            className="lightbox"
            role="dialog"
            aria-label={t("Просмотр изображения")}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setViewer(null);
            }}
          >
            <header>
              <span>{viewer.name}</span>
              <button
                type="button"
                onClick={() => void vm.actions.openAttachment(viewer.id)}
              >
                <ExternalLink size={15} />
                {t("Открыть в Windows")}
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={t("Закрыть изображение")}
                onClick={() => setViewer(null)}
              >
                <X size={20} />
              </button>
            </header>
            <img src={mediaUrl(viewer.hash, false)} alt={viewer.name} />
          </div>
        )}
      </aside>
    </>
  );
}
