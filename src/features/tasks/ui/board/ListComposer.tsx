import { useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { useWorkspace } from "../../presentation/TasksContext";
import { useTranslator } from "../../../../platform/localization/presentation/LanguageProvider";

export function ListComposer({ boardId }: { boardId: string }) {
  const t = useTranslator();
  const { act } = useWorkspace();
  const [open, setOpen] = useState(false),
    [title, setTitle] = useState(""),
    [error, setError] = useState(false),
    [pending, setPending] = useState(false);
  const busy = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => button.current?.focus());
  };
  return (
    <div className="list-composer">
      {!open ? (
        <button
          ref={button}
          type="button"
          className="add-column"
          onClick={() => setOpen(true)}
        >
          <Plus size={17} />
          {t("Добавить колонку")}
        </button>
      ) : (
        <form
          className="new-list"
          onSubmit={async (e) => {
            const form = e.currentTarget;
            e.preventDefault();
            if (busy.current || !title.trim()) return;
            busy.current = true;
            setPending(true);
            setError(false);
            const result = await act("list.create", { boardId, title });
            busy.current = false;
            setPending(false);
            if (result) {
              setTitle("");
              form.scrollIntoView({ block: "nearest", inline: "nearest" });
            } else setError(true);
          }}
        >
          <input
            autoFocus
            aria-label={t("Название колонки")}
            readOnly={pending}
            maxLength={200}
            value={title}
            placeholder={t("Название колонки")}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && !pending) {
                e.stopPropagation();
                close();
              }
              if (e.nativeEvent.isComposing && e.key === "Enter")
                e.preventDefault();
            }}
          />
          {error && (
            <small role="alert">
              {t("Не удалось сохранить. Повторите попытку.")}
            </small>
          )}
          <div>
            <button className="primary" disabled={pending || !title.trim()}>
              {t("Добавить")}
            </button>
            <button
              type="button"
              disabled={pending}
              aria-label={t("Отмена")}
              onClick={close}
            >
              <X size={16} />
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
