import { useRef, useState } from "react";
import { useTranslator } from "../../../../platform/localization/presentation/LanguageProvider";

/** A draft survives a failed command; Enter and blur cannot submit twice. */
export function InlineTitle({
  title,
  label,
  onSave,
}: {
  title: string;
  label: string;
  onSave: (value: string) => Promise<unknown>;
}) {
  const t = useTranslator();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const [error, setError] = useState(false);
  const busy = useRef(false);
  const cancelled = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const finish = () => {
    setEditing(false);
    requestAnimationFrame(() =>
      trigger.current?.focus({ preventScroll: true }),
    );
  };
  const save = async () => {
    if (cancelled.current || busy.current) return;
    if (!draft.trim()) {
      setError(true);
      return;
    }
    if (draft.trim() === title) {
      finish();
      return;
    }
    busy.current = true;
    const result = await onSave(draft.trim());
    busy.current = false;
    if (result) finish();
    else setError(true);
  };
  return editing ? (
    <div className="inline-title">
      <input
        autoFocus
        aria-label={label}
        value={draft}
        maxLength={200}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          setDraft(e.target.value);
          setError(false);
        }}
        onBlur={() => void save()}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") {
            e.preventDefault();
            void save();
          }
          if (e.key === "Escape") {
            e.stopPropagation();
            cancelled.current = true;
            finish();
          }
        }}
      />
      {error && (
        <small role="alert">
          {t("Не удалось сохранить. Проверьте название и повторите.")}
        </small>
      )}
    </div>
  ) : (
    <button
      ref={trigger}
      type="button"
      className="column-name"
      onClick={() => {
        cancelled.current = false;
        setDraft(title);
        setEditing(true);
      }}
    >
      {title}
    </button>
  );
}
