import { useMotionClose } from "../../../app/presentation/useMotionClose";
import { useDialogLayer } from "../../../app/presentation/useDialogLayer";
// Shared viewer for HTML attachments (Tasks cards and idea nodes).
// The document runs in a sandboxed iframe: scripts allowed, opaque origin,
// no forms, popups or top navigation, and an offline CSP from main.
import { useEffect, useState } from "react";
import {
  ExternalLink,
  Monitor,
  RotateCw,
  Smartphone,
  Tablet,
  X,
} from "lucide-react";
import { useTranslator } from "../../localization/presentation/LanguageProvider";
import { previewUrl } from "../contracts";

const WIDTHS = { phone: 390, tablet: 820, desktop: null } as const;
type Device = keyof typeof WIDTHS;

export function HtmlPreviewDialog({
  hash,
  name,
  onClose: finishClose,
  onOpenExternal,
}: {
  hash: string;
  name: string;
  onClose: () => void;
  onOpenExternal: () => void;
}) {
  const { exiting, close: onClose } = useMotionClose(finishClose);
  const t = useTranslator();
  const layer = useDialogLayer(onClose);
  const [device, setDevice] = useState<Device>("desktop"),
    [light, setLight] = useState(true),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    const unsubscribe = window.htmlPreview.onEscape(onClose);
    return () => {
      unsubscribe();
    };
  }, [onClose]);
  const devices: [Device, string, typeof Monitor][] = [
    ["phone", t("Телефон"), Smartphone],
    ["tablet", t("Планшет"), Tablet],
    ["desktop", t("Компьютер"), Monitor],
  ];
  const width = WIDTHS[device];
  return (
    <div
      ref={layer as React.RefObject<HTMLDivElement>}
      className={"html-preview-layer " + (exiting ? "layer-exiting" : "")}
      role="dialog"
      aria-modal="true"
      aria-label={t("Превью HTML")}
    >
      <header className="html-preview-toolbar">
        <strong title={name}>{name}</strong>
        <div
          className="html-preview-devices"
          role="group"
          aria-label={t("Ширина экрана")}
        >
          {devices.map(([key, label, Icon]) => (
            <button
              type="button"
              key={key}
              aria-pressed={device === key}
              className={device === key ? "active" : ""}
              onClick={() => setDevice(key)}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </div>
        <label className="html-preview-toggle">
          <input
            type="checkbox"
            checked={light}
            onChange={() => setLight(!light)}
          />
          {t("Светлый фон")}
        </label>
        <button type="button" onClick={() => setRevision((r) => r + 1)}>
          <RotateCw size={14} />
          {t("Обновить")}
        </button>
        <button type="button" onClick={onOpenExternal}>
          <ExternalLink size={14} />
          {t("Открыть в Windows")}
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={t("Закрыть превью")}
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>
      <div className={"html-preview-stage" + (light ? " light" : "")}>
        <iframe
          key={revision}
          title={name}
          src={previewUrl(hash)}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          style={width ? { width } : undefined}
        />
      </div>
      <footer className="html-preview-note">
        {t(
          "Превью работает без интернета: внешние скрипты, шрифты и картинки по ссылкам не загружаются.",
        )}
      </footer>
    </div>
  );
}
