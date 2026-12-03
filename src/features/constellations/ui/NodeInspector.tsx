import { useEffect, useState } from "react";
import {
  ChevronRight,
  ExternalLink,
  Image,
  Link2,
  Maximize2,
  Minimize2,
  Paperclip,
  Plus,
  Trash2,
  Unlink,
  X,
} from "lucide-react";
import type { IdeaAttachment, NodeColor } from "../contracts";
import type { ConstellationsViewModel } from "../presentation/useConstellations";
import { RichTextEditor } from "../../../platform/editor/ui/RichTextEditor";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import {
  mediaUrl,
  thumbnailUrl,
} from "../../../platform/files/presentation/media";
import { isHtmlPreviewable } from "../../../platform/preview/contracts";
import { HtmlPreviewDialog } from "../../../platform/preview/ui/HtmlPreviewDialog";
import { planetColors } from "./palette";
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
          <div className="const-reader-section">
            <h3>
              <Image size={16} />
              {t("Изображения и файлы")}
              <span>{vm.attachments.length || ""}</span>
            </h3>
            {vm.attachments.length > 0 ? (
              <div className="const-attachments">
                {vm.attachments.map((a) => (
                  <div className="const-attachment" key={a.id}>
                    <button
                      type="button"
                      className="const-attachment-image"
                      aria-label={t("Посмотреть ") + a.name}
                      onClick={() =>
                        a.mime.startsWith("image/")
                          ? setViewer(a)
                          : isHtmlPreviewable(a.name)
                            ? setPreview(a)
                            : void vm.actions.openAttachment(a.id)
                      }
                    >
                      {thumbnailUrl(a.hash, a) ? (
                        <img
                          src={thumbnailUrl(a.hash, a)!}
                          alt={a.name}
                          loading="lazy"
                        />
                      ) : (
                        <Paperclip size={22} />
                      )}
                    </button>
                    <div>
                      <strong>{a.name}</strong>
                      <span>
                        {Math.max(1, Math.round(a.size / 1024))}{" "}
                        {language === "en" ? "KB" : "КБ"}
                        {node.coverId === a.id ? t(" · Обложка") : ""}
                      </span>
                      <div>
                        {isHtmlPreviewable(a.name) && (
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => setPreview(a)}
                          >
                            {t("Превью")}
                          </button>
                        )}
                        {a.mime.startsWith("image/") && (
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => vm.actions.toggleCover(a.id)}
                          >
                            {node.coverId === a.id
                              ? t("Убрать обложку")
                              : t("На обложку")}
                          </button>
                        )}
                        <button
                          type="button"
                          className="text-button danger-text"
                          onClick={() => void vm.actions.removeAttachment(a.id)}
                        >
                          {t("Убрать")}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="const-drop-hint">
                {t("Перетащите сюда файлы или вставьте картинку через Ctrl+V.")}
              </p>
            )}
            <div className="const-file-actions">
              <button type="button" onClick={() => void vm.actions.addFiles()}>
                <Paperclip size={14} />
                {t("Добавить файл")}
              </button>
              <button
                type="button"
                onClick={() => void vm.actions.pasteImage()}
              >
                {t("Вставить картинку")}
              </button>
            </div>
          </div>
          <div className="const-reader-section">
            <h3>{t("Структура идеи")}</h3>
            {node.parentId && (
              <label className="const-parent-field">
                {t("Родительский узел")}
                <select
                  value={node.parentId}
                  onChange={(e) => vm.actions.changeParent(e.target.value)}
                >
                  {vm.parentOptions.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="const-structural-actions">
              <button
                type="button"
                onClick={() => void vm.actions.addNode(node.id)}
              >
                <Plus size={14} />
                {t("Добавить подсистему")}
              </button>
              <button type="button" onClick={() => vm.actions.enter(node.id)}>
                {t("Войти в ветку")}
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
          <div className="const-reader-section">
            <h3>
              <Link2 size={15} />
              {t("Связи")}
            </h3>
            {vm.selectedLinks.map((link) => {
              const otherId =
                  link.sourceId === node.id ? link.targetId : link.sourceId,
                other = vm.allNodes.find((n) => n.id === otherId);
              return (
                <div className="const-link-row" key={link.id}>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => vm.actions.select(otherId)}
                  >
                    {other?.title || otherId}
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={t("Удалить связь")}
                    onClick={() => void vm.actions.removeLink(link.id)}
                  >
                    <Unlink size={13} />
                  </button>
                </div>
              );
            })}
            <button
              type="button"
              className={"quiet-button " + (vm.linkFrom ? "active" : "")}
              onClick={() => vm.setLinkFrom(vm.linkFrom ? null : node.id)}
            >
              <Link2 size={14} />
              {vm.linkFrom ? t("Отменить связь") : t("Связать с узлом")}
            </button>
          </div>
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
