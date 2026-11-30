import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  CornerDownLeft,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { Checklist } from "../../../../shared/types";
import { checklistProgress } from "../../presentation/cardSelectors";
import { useTranslator as useT } from "../../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../../presentation/TasksContext";
export function ChecklistSection({
  checklist,
  hiddenDone,
  toggleHidden,
}: {
  checklist: Checklist;
  hiddenDone: boolean;
  toggleHidden: () => void;
}) {
  const translateText = useT();
  const { data, act, ask } = useWorkspace();
  const [draft, setDraft] = useState("");
  const { items, percent } = checklistProgress(data, checklist.id);
  return (
    <section className="card-section checklist">
      <div className="checklist-heading">
        <h3>
          <CheckSquare size={18} />
          <button
            type="button"
            className="heading-button"
            onClick={async () => {
              const title = await ask({
                title: translateText("Название чек-листа"),
                label: translateText("Название"),
                initial: checklist.title,
              });
              if (title)
                await act("checklist.update", { id: checklist.id, title });
            }}
          >
            {checklist.title}
          </button>
        </h3>
        <div>
          <button type="button" className="text-button" onClick={toggleHidden}>
            {hiddenDone
              ? translateText("Показать выполненные")
              : translateText("Скрыть выполненные")}
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={translateText("Удалить чек-лист ") + checklist.title}
            onClick={async () => {
              if (
                await ask({
                  title: translateText("Удалить чек-лист?"),
                  confirm: true,
                  danger: true,
                  description: checklist.title,
                })
              )
                await act("checklist.delete", { id: checklist.id });
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      <div className="checklist-progress">
        <span>{percent}%</span>
        <div
          role="progressbar"
          aria-label={translateText("Прогресс ") + checklist.title}
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i style={{ width: percent + "%" }} />
        </div>
      </div>
      <div className="checklist-items">
        {items.map((item, index) =>
          hiddenDone && item.done ? null : (
            <div
              className={"check-item " + (item.done ? "done" : "")}
              key={item.id}
            >
              <label>
                <ItemCheckbox
                  done={item.done}
                  onToggle={(done) => act("item.update", { id: item.id, done })}
                />
                <span
                  onDoubleClick={async () => {
                    const title = await ask({
                      title: translateText("Изменить пункт"),
                      label: translateText("Текст"),
                      initial: item.title,
                    });
                    if (title) await act("item.update", { id: item.id, title });
                  }}
                >
                  {item.title}
                </span>
              </label>
              <div className="item-actions">
                <button
                  type="button"
                  className="icon-button"
                  disabled={!index}
                  aria-label={translateText("Поднять ") + item.title}
                  onClick={() =>
                    void act("item.move", { id: item.id, index: index - 1 })
                  }
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  disabled={index === items.length - 1}
                  aria-label={translateText("Опустить ") + item.title}
                  onClick={() =>
                    void act("item.move", { id: item.id, index: index + 1 })
                  }
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={translateText("Удалить пункт ") + item.title}
                  onClick={() => void act("item.delete", { id: item.id })}
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          ),
        )}
      </div>
      <form
        className="checklist-add"
        onSubmit={async (e) => {
          e.preventDefault();
          if (draft.trim()) {
            await act("item.create", {
              checklistId: checklist.id,
              title: draft,
            });
            setDraft("");
          }
        }}
      >
        <Plus size={15} />
        <input
          aria-label={translateText("Новый пункт: ") + checklist.title}
          placeholder={translateText("Добавить пункт\u2026")}
          value={draft}
          maxLength={2000}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button
          type="submit"
          className="icon-button"
          aria-label={translateText("Сохранить пункт")}
          disabled={!draft.trim()}
        >
          <CornerDownLeft size={15} />
        </button>
      </form>
    </section>
  );
}

/**
 * Shows the toggled state immediately while the command is in flight, then
 * follows the committed snapshot again (reverting if the command failed).
 */
function ItemCheckbox({
  done,
  onToggle,
}: {
  done: boolean;
  onToggle: (done: boolean) => Promise<unknown>;
}) {
  const [pending, setPending] = useState<boolean | null>(null);
  return (
    <input
      type="checkbox"
      checked={pending ?? done}
      onChange={() => {
        const next = !(pending ?? done);
        setPending(next);
        void onToggle(next).finally(() => setPending(null));
      }}
    />
  );
}
