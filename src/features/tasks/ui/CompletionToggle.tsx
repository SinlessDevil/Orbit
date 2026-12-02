import { useState } from "react";
import { Check } from "lucide-react";

/** Immediate local feedback; committed state wins after the command settles. */
export function CompletionToggle({
  done,
  onToggle,
  label,
  large = false,
  disabled = false,
}: {
  done: boolean;
  onToggle: (value: boolean) => Promise<unknown>;
  label: string;
  large?: boolean;
  disabled?: boolean;
}) {
  const [pending, setPending] = useState<boolean | null>(null);
  const checked = pending ?? done;
  return (
    <button
      type="button"
      className={
        "completion " + (large ? "large " : "") + (checked ? "checked" : "")
      }
      disabled={disabled}
      aria-disabled={disabled || pending !== null}
      aria-busy={pending !== null}
      aria-label={label}
      aria-pressed={checked}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        if (pending !== null || disabled) return;
        const next = !checked;
        setPending(next);
        void onToggle(next).finally(() => setPending(null));
      }}
    >
      {checked && <Check size={large ? 16 : 13} strokeWidth={2.6} />}
    </button>
  );
}
