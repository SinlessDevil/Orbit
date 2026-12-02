// Inline form at the bottom of a column; Enter adds and keeps it open, Escape closes.
import { useRef, useState } from "react";
import { X } from "lucide-react";
import { useTranslator as useT } from "../../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../../presentation/TasksContext";

export function NewCardForm({
  listId,
  listTitle,
  onDone,
  filtered = false,
}: {
  listId: string;
  listTitle: string;
  onDone: () => void;
  filtered?: boolean;
}) {
  const translateText = useT();
  const { act, notify } = useWorkspace();
  const [title, setTitle] = useState("");
  const [pending, setPending] = useState(false),
    [error, setError] = useState(false);
  const busy = useRef(false);
  return (
    <form
      className="new-card"
      onSubmit={async (e) => {
        e.preventDefault();
        if (title.trim() && !busy.current) {
          busy.current = true;
          setPending(true);
          setError(false);
          const result = await act("card.create", { listId: listId, title });
          busy.current = false;
          setPending(false);
          if (result) {
            setTitle("");
            if (filtered)
              notify(
                translateText(
                  "Карточка создана. Если она не видна, сбросьте фильтры.",
                ),
              );
          } else setError(true);
        }
      }}
    >
      <textarea
        aria-label={translateText("Название новой карточки в ") + listTitle}
        autoFocus
        value={title}
        readOnly={pending}
        maxLength={200}
        placeholder={translateText("Что нужно сделать?")}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape" && !pending) {
            onDone();
          }
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
        rows={2}
      />
      {error && (
        <small role="alert">
          {translateText("Не удалось сохранить. Повторите попытку.")}
        </small>
      )}
      <div>
        <button
          type="submit"
          className="primary"
          disabled={pending || !title.trim()}
        >
          {translateText("Добавить")}
        </button>
        <button
          type="button"
          className="icon-button"
          disabled={pending}
          aria-label={translateText("Отменить добавление")}
          onClick={() => {
            onDone();
          }}
        >
          <X size={18} />
        </button>
      </div>
    </form>
  );
}
