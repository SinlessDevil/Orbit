// Text/confirm prompt used through AppInteractions.ask.
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useTranslator } from "../../platform/localization/presentation/LanguageProvider";
import type { AskOptions } from "./interactions";

import { useDialogLayer } from "./useDialogLayer";

type PendingPrompt = AskOptions & { resolve: (value: string | null) => void };

/** Promise-based prompt state: `ask` opens the dialog, `close` resolves it. */
export function usePrompt() {
  const [prompt, setPrompt] = useState<PendingPrompt | null>(null);
  const ask = (options: AskOptions) =>
    new Promise<string | null>((resolve) => setPrompt({ ...options, resolve }));
  const close = (value: string | null) => {
    prompt?.resolve(value);
    setPrompt(null);
  };
  return { prompt, ask, close };
}

export function PromptDialog({
  options,
  close,
}: {
  options: AskOptions;
  close: (value: string | null) => void;
}) {
  const translateText = useTranslator();
  const [value, setValue] = useState(options.initial || "");
  const layer = useDialogLayer(() => close(null));
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.select();
  }, []);
  return (
    <div
      className="modal-backdrop prompt-layer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close(null);
      }}
    >
      <form
        ref={layer as React.RefObject<HTMLFormElement>}
        className="prompt-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={options.title}
        onSubmit={(e) => {
          e.preventDefault();
          if (options.confirm || value.trim())
            close(options.confirm ? "yes" : value.trim());
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            close(null);
          }
        }}
      >
        <header>
          <h2>{options.title}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label={translateText("Закрыть диалог")}
            onClick={() => close(null)}
          >
            <X size={19} />
          </button>
        </header>
        {options.description && <p className="muted">{options.description}</p>}
        {!options.confirm && (
          <label className="field">
            {options.label || translateText("Название")}
            <input
              ref={input}
              autoFocus
              value={value}
              maxLength={2000}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
        )}
        <footer>
          <button type="button" onClick={() => close(null)}>
            {translateText("Отмена")}
          </button>
          <button
            type="submit"
            className={options.danger ? "destructive" : "primary"}
            disabled={!options.confirm && !value.trim()}
            autoFocus={options.confirm}
          >
            {options.submit ||
              (options.danger
                ? translateText("Удалить")
                : options.confirm
                  ? translateText("Подтвердить")
                  : translateText("Сохранить"))}
          </button>
        </footer>
      </form>
    </div>
  );
}
