// Shared first-load state of a section: a spinner, or the error with Retry.
import { LoaderCircle } from "lucide-react";
import { useTranslator } from "../../platform/localization/presentation/LanguageProvider";

export function SectionLoading({
  label,
  error,
  onRetry,
  className = "",
}: {
  label: string;
  error: string;
  onRetry: () => void;
  /** A section may add its own backdrop (the 3D space is dark blue). */
  className?: string;
}) {
  const t = useTranslator();
  return (
    <div className={"section-loading " + className} role="status">
      {error ? (
        <>
          <span>{error}</span>
          <button type="button" onClick={onRetry}>
            {t("Повторить")}
          </button>
        </>
      ) : (
        <>
          <LoaderCircle className="spinner" size={19} />
          {label}
        </>
      )}
    </div>
  );
}
