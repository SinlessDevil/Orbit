import { X } from "lucide-react";
import { useTranslator } from "../../platform/localization/presentation/LanguageProvider";

export function Toast({
  message,
  onClose,
}: {
  message: string;
  onClose: () => void;
}) {
  const translateText = useTranslator();
  return (
    <div className="toast" role="status">
      <span>{message}</span>
      <button
        type="button"
        className="icon-button"
        aria-label={translateText("Закрыть сообщение")}
        onClick={onClose}
      >
        <X size={15} />
      </button>
    </div>
  );
}
