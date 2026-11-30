import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { useTranslator } from "../../platform/localization/presentation/LanguageProvider";
/** Side panel frame shared by app and system panels. */
export function Panel({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const translateText = useTranslator();
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".prompt-layer"))
        onClose();
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onClose]);
  return (
    <div
      className="modal-backdrop panel-layer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className={"panel-dialog " + (wide ? "wide" : "")}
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
