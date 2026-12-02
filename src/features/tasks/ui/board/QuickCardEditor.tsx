import { useMotionClose } from "../../../../app/presentation/useMotionClose";
import { useRef, useState } from "react";
import { X } from "lucide-react";
import { useDialogLayer } from "../../../../app/presentation/useDialogLayer";
import { useTranslator } from "../../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../../presentation/TasksContext";
import { activeCards, activeLists } from "../../presentation/boardSelectors";
import { LabelPicker } from "../card-editor/LabelsSection";
import type { Card } from "../../../../shared/types";

/** Explicit move/copy works with a keyboard and across boards, independent of DnD. */
export function QuickCardEditor({
  card,
  onClose: finishClose,
}: {
  card: Card;
  onClose: () => void;
}) {
  const { exiting, close: onClose } = useMotionClose(finishClose);
  const t = useTranslator();
  const { data, act, openCard } = useWorkspace();
  const layer = useDialogLayer(onClose);
  const origin = data.lists.find((l) => l.id === card.listId)!;
  const [title, setTitle] = useState(card.title),
    [boardId, setBoard] = useState(origin.boardId),
    [listId, setList] = useState(card.listId),
    [index, setIndex] = useState(0);
  const [pending, setPending] = useState(false),
    [error, setError] = useState(false);
  const busy = useRef(false);
  const lists = activeLists(data, boardId);
  const run = async (fn: () => Promise<unknown>) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(false);
    const result = await fn();
    busy.current = false;
    setPending(false);
    if (result) onClose();
    else setError(true);
  };
  return (
    <div
      className="modal-backdrop quick-card-layer"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <section
        className={"quick-card-editor " + (exiting ? "layer-exiting" : "")}
        ref={layer}
        role="dialog"
        aria-modal="true"
        aria-label={t("Быстрое редактирование")}
      >
        <header>
          <h2>{t("Быстрое редактирование")}</h2>
          <button
            type="button"
            aria-label={t("Закрыть окно")}
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </header>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim())
              void run(() => act("card.update", { id: card.id, title }));
          }}
        >
          <textarea
            autoFocus
            aria-label={t("Название задачи")}
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            rows={3}
          />
          <button className="primary" disabled={pending || !title.trim()}>
            {t("Сохранить")}
          </button>
        </form>
        <LabelPicker cardId={card.id} boardId={origin.boardId} />
        <label className="field">
          {t("Доска")}
          <select
            value={boardId}
            onChange={(e) => {
              setBoard(e.target.value);
              setList(activeLists(data, e.target.value)[0]?.id || "");
              setIndex(0);
            }}
          >
            {data.boards
              .filter((b) => !b.archived)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          {t("Колонка")}
          <select
            value={listId}
            onChange={(e) => {
              setList(e.target.value);
              setIndex(0);
            }}
          >
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t("Позиция")}
          <select
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
          >
            {Array.from(
              {
                length:
                  activeCards(data, listId).filter((c) => c.id !== card.id)
                    .length + 1,
              },
              (_, i) => (
                <option key={i} value={i}>
                  {i + 1}
                </option>
              ),
            )}
          </select>
        </label>
        <div className="section-buttons">
          <button
            disabled={pending || !listId}
            onClick={() =>
              void run(() => act("card.move", { id: card.id, listId, index }))
            }
          >
            {t("Переместить")}
          </button>
          <button
            disabled={pending || !listId}
            onClick={() =>
              void run(() =>
                act("card.copy", { id: card.id, listId, asTemplate: false }),
              )
            }
          >
            {t("Копировать")}
          </button>
          <button
            disabled={pending}
            onClick={() =>
              void run(() =>
                act("card.update", { id: card.id, archived: true }),
              )
            }
          >
            {t("В архив")}
          </button>
        </div>
        {error && (
          <p role="alert">{t("Не удалось сохранить. Повторите попытку.")}</p>
        )}
        <button
          disabled={pending}
          onClick={() => {
            onClose();
            openCard(card.id);
          }}
        >
          {t("Открыть карточку")}
        </button>
      </section>
    </div>
  );
}
