// Sections of the node inspector: images and files, structure (parent,
// sub-ideas, entering the branch) and extra links. Views only; every change
// goes through the Constellations ViewModel actions.
import {
  ChevronRight,
  Image,
  Link2,
  Paperclip,
  Plus,
  Unlink,
} from "lucide-react";
import type { IdeaAttachment, IdeaNode } from "../contracts";
import type { ConstellationsViewModel } from "../presentation/useConstellations";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import { thumbnailUrl } from "../../../platform/files/presentation/media";
import { isHtmlPreviewable } from "../../../platform/preview/contracts";

export function NodeAttachments({
  vm,
  node,
  onView,
  onPreview,
}: {
  vm: ConstellationsViewModel;
  node: IdeaNode;
  onView: (a: IdeaAttachment) => void;
  onPreview: (a: IdeaAttachment) => void;
}) {
  const t = useTranslator(),
    language = useLanguage();
  return (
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
                    ? onView(a)
                    : isHtmlPreviewable(a.name)
                      ? onPreview(a)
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
                      onClick={() => onPreview(a)}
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
        <button type="button" onClick={() => void vm.actions.pasteImage()}>
          {t("Вставить картинку")}
        </button>
      </div>
    </div>
  );
}

export function NodeStructure({
  vm,
  node,
}: {
  vm: ConstellationsViewModel;
  node: IdeaNode;
}) {
  const t = useTranslator();
  return (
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
        <button type="button" onClick={() => void vm.actions.addNode(node.id)}>
          <Plus size={14} />
          {t("Добавить подсистему")}
        </button>
        <button type="button" onClick={() => vm.actions.enter(node.id)}>
          {t("Войти в ветку")}
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

export function NodeLinks({
  vm,
  node,
}: {
  vm: ConstellationsViewModel;
  node: IdeaNode;
}) {
  const t = useTranslator();
  return (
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
  );
}
