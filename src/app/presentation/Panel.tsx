import { useMotionClose } from "./useMotionClose";
import { type ReactNode } from "react";
import { X } from "lucide-react";
import { useTranslator } from "../../platform/localization/presentation/LanguageProvider";
import { useDialogLayer } from "./useDialogLayer";
/** Side panel frame shared by app and system panels. */
export function Panel({
  title,
  children,
  onClose: finishClose,
  canClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  /** Asked before closing starts; false keeps the panel open (an operation runs). */
  canClose?: () => boolean;
  wide?: boolean;
}) {
  const { exiting, close: onClose } = useMotionClose(finishClose, canClose);
  const translateText = useTranslator();
  const layer = useDialogLayer(onClose);
  return (
    <div
      className="modal-backdrop panel-layer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        ref={layer}
        className={
          "panel-dialog " +
          (wide ? "wide " : "") +
          (exiting ? "layer-exiting" : "")
        }
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <h2>{title}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label={translateText("Закрыть окно")}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        <div className="panel-body">{children}</div>
      </section>
    </div>
  );
}
