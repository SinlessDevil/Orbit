// Shared full-size image viewer for attachments of any section: the image,
// its name, "Open in Windows" and close. Click outside closes it.
import { ExternalLink, X } from "lucide-react";
import { useTranslator } from "../../localization/presentation/LanguageProvider";
import { mediaUrl } from "../presentation/media";
import { useDialogLayer } from "../../../app/presentation/useDialogLayer";

export function ImageLightbox({
  hash,
  name,
  onOpenExternal,
  onClose,
}: {
  hash: string;
  name: string;
  onOpenExternal: () => void;
  onClose: () => void;
}) {
  const t = useTranslator();
  // Its own dialog layer: Escape closes the image, not the editor below.
  const layer = useDialogLayer(onClose);
  return (
    <div
      ref={layer as React.RefObject<HTMLDivElement>}
      className="lightbox"
      role="dialog"
      aria-label={t("Просмотр изображения")}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <header>
        <span>{name}</span>
        <button type="button" onClick={onOpenExternal}>
          <ExternalLink size={15} />
          {t("Открыть в Windows")}
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={t("Закрыть изображение")}
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </header>
      <img src={mediaUrl(hash, false)} alt={name} />
    </div>
  );
}
