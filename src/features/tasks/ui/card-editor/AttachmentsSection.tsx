import { useDialogLayer } from "../../../../app/presentation/useDialogLayer";
import { ExternalLink, Image, Paperclip, Plus, X } from "lucide-react";
import type { Attachment } from "../../../../shared/types";
import type { CardEditor } from "../../presentation/useCardEditor";
import { useTranslator as useT } from "../../../../platform/localization/presentation/LanguageProvider";
import { formatBytes as bytes } from "../../../../platform/localization/format";
import {
  mediaUrl as media,
  thumbnailUrl,
} from "../../../../platform/files/presentation/media";
import { useWorkspace } from "../../presentation/TasksContext";
import { useState } from "react";
import { isHtmlPreviewable } from "../../../../platform/preview/contracts";
import { HtmlPreviewDialog } from "../../../../platform/preview/ui/HtmlPreviewDialog";
export function AttachmentsSection({
  editor,
  onView,
}: {
  editor: CardEditor;
  onView: (attachment: Attachment) => void;
}) {
  const translateText = useT();
  const { data, act, ask } = useWorkspace();
  const { card, attachments } = editor;
  const id = card.id;
  const [preview, setPreview] = useState<Attachment | null>(null);
  return (
    <section className="card-section">
      {preview && (
        <HtmlPreviewDialog
          hash={preview.blobHash}
          name={preview.name}
          onClose={() => setPreview(null)}
          onOpenExternal={() => editor.openAttachment(preview.id)}
        />
      )}
      <h3>
        <Paperclip size={18} />
        {translateText("Вложения")}
        <span className="section-note">{attachments.length || ""}</span>
      </h3>
      {attachments.length > 0 ? (
        <div className="attachments-grid">
          {attachments.map((a) => (
            <div className="attachment" key={a.id}>
              <button
                type="button"
                className="attachment-preview"
                aria-label={translateText("Посмотреть ") + a.name}
                onClick={() =>
                  a.mime.startsWith("image/")
                    ? onView(a)
                    : isHtmlPreviewable(a.name)
                      ? setPreview(a)
                      : editor.openAttachment(a.id)
                }
              >
                {thumbnailUrl(a.blobHash, a) ? (
                  <img
                    src={thumbnailUrl(a.blobHash, a)!}
                    loading="lazy"
                    alt={a.name}
                  />
                ) : a.mime.startsWith("image/") ? (
                  <Image size={28} />
                ) : (
                  <Paperclip size={26} />
                )}
              </button>
              <div className="attachment-info">
                <span title={a.name}>{a.name}</span>
                <small>
                  {bytes(a.size, data.settings.language)}
                  {card.coverId === a.id
                    ? translateText(" \u00B7 Обложка")
                    : ""}
                </small>
                <div className="attachment-actions">
                  {isHtmlPreviewable(a.name) && (
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setPreview(a)}
                    >
                      {translateText("Превью")}
                    </button>
                  )}
                  {a.mime.startsWith("image/") && (
                    <button
                      type="button"
                      className="text-button"
                      onClick={() =>
                        void act("attachment.cover", {
                          cardId: id,
                          attachmentId: card.coverId === a.id ? null : a.id,
                        })
                      }
                    >
                      {card.coverId === a.id
                        ? translateText("Убрать обложку")
                        : translateText("На обложку")}
                    </button>
                  )}
                  <button
                    type="button"
                    className="text-button danger-text"
                    onClick={async () => {
                      if (
                        await ask({
                          title: translateText("Убрать вложение?"),
                          confirm: true,
                          description: a.name,
                          submit: translateText("Убрать"),
                        })
                      )
                        await act("attachment.remove", { id: a.id });
                    }}
                  >
                    {translateText("Убрать")}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="attachment-empty">
          {translateText(
            "Перетащите сюда файлы или вставьте картинку через Ctrl+V.",
          )}
        </div>
      )}
      <div className="section-buttons">
        <button
          type="button"
          className="quiet-button"
          onClick={() => void editor.addFiles()}
        >
          <Plus size={14} />
          {translateText("Добавить файл")}
        </button>
        <button
          type="button"
          className="quiet-button"
          onClick={() => void editor.pasteImage()}
        >
          {translateText("Вставить картинку")}
        </button>
      </div>
    </section>
  );
}
export function ImageViewer({
  attachment: viewer,
  onClose,
  onOpenExternal,
}: {
  attachment: Attachment;
  onClose: () => void;
  onOpenExternal: (id: string) => void;
}) {
  const translateText = useT();
  const layer = useDialogLayer(onClose);
  return (
    <div
      ref={layer as React.RefObject<HTMLDivElement>}
      className="lightbox"
      role="dialog"
      aria-label={translateText("Просмотр изображения")}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <header>
        <span>{viewer.name}</span>
        <button type="button" onClick={() => onOpenExternal(viewer.id)}>
          <ExternalLink size={15} />
          {translateText("Открыть в Windows")}
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={translateText("Закрыть изображение")}
          onClick={() => onClose()}
        >
          <X size={20} />
        </button>
      </header>
      <img src={media(viewer.blobHash, false)} alt={viewer.name} />
    </div>
  );
}
