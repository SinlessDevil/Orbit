// Inline form at the bottom of a column; Enter adds and keeps it open, Escape closes.
import { useState } from "react";
import { X } from "lucide-react";
import { useTranslator as useT } from "../../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../../presentation/TasksContext";

export function NewCardForm({
  listId,
  listTitle,
  onDone,
}: {
  listId: string;
  listTitle: string;
  onDone: () => void;
}) {
  const translateText = useT();
  const { act } = useWorkspace();
  const [title, setTitle] = useState("");
  return (
    <form
      className="new-card"
      onSubmit={async (e) => {
        e.preventDefault();
        if (title.trim()) {
          await act("card.create", { listId: listId, title });
          setTitle("");
        }
      }}
    >
      <textarea
        aria-label={translateText("Название новой карточки в ") + listTitle}
        autoFocus
        value={title}
        maxLength={200}
        placeholder={translateText("Что нужно сделать?")}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            onDone();
          }
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
        rows={2}
      />
      <div>
        <button type="submit" className="primary" disabled={!title.trim()}>
          {translateText("Добавить")}
        </button>
        <button
          type="button"
          className="icon-button"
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
