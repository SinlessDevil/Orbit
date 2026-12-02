import { CompletionToggle } from "../CompletionToggle";
import { createPortal } from "react-dom";
import { useState } from "react";
import { QuickCardEditor } from "./QuickCardEditor";
// One card on the board: cover, labels, completion toggle and indicators.
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlignLeft,
  CalendarDays,
  Check,
  CheckSquare,
  Paperclip,
  Pencil,
} from "lucide-react";
import type { Card } from "../../../../shared/types";
import { useTranslator as useT } from "../../../../platform/localization/presentation/LanguageProvider";
import { mediaUrl as media } from "../../../../platform/files/presentation/media";
import { formatShortDate as shortDate } from "../../../../platform/localization/format";
import { useWorkspace } from "../../presentation/TasksContext";
import { cardSummary } from "../../presentation/cardSelectors";

export function CardTile({
  card,
  listId = card.listId,
  disabled = false,
  dragging = false,
}: {
  card: Card;
  listId?: string;
  disabled?: boolean;
  dragging?: boolean;
}) {
  const [quick, setQuick] = useState(false);
  const translateText = useT();
  const { data, act, openCard } = useWorkspace();
  const sortable = useSortable({
    id: "card:" + card.id,
    disabled,
    data: { kind: "card", cardId: card.id, listId },
  });
  return (
    <article
      className={
        "task-card " +
        (card.done ? "task-done " : "") +
        (sortable.isDragging || dragging ? "card-drag-source" : "")
      }
      data-card-id={card.id}
      ref={sortable.setNodeRef}
      style={{
        transform: CSS.Transform.toString(sortable.transform),
        transition: sortable.transition,
      }}
      {...sortable.attributes}
      {...sortable.listeners}
      role="group"
      tabIndex={0}
      aria-label={translateText("Переместить карточку ") + card.title}
      onClick={() => {
        if (!sortable.isDragging) openCard(card.id);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter") sortable.listeners?.onKeyDown?.(e);
        if (e.key === "Enter" && e.target === e.currentTarget) {
          e.preventDefault();
          openCard(card.id);
        }
      }}
    >
      <CardFace card={card} />
      <button
        type="button"
        className="card-quick-edit icon-button"
        aria-label={translateText("Редактировать карточку ") + card.title}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setQuick(true);
        }}
      >
        <Pencil size={13} />
      </button>
      {quick &&
        createPortal(
          <QuickCardEditor card={card} onClose={() => setQuick(false)} />,
          document.body,
        )}
    </article>
  );
}

export function CardFace({
  card,
  preview = false,
}: {
  card: Card;
  preview?: boolean;
}) {
  const translateText = useT();
  const { data, act } = useWorkspace();
  const summary = cardSummary(data, card, new Date());
  return (
    <>
      {summary.cover?.hasPreview && (
        <img
          className="task-thumb"
          src={media(summary.cover.blobHash)}
          alt=""
          loading="lazy"
          draggable={false}
        />
      )}
      <div
        className={
          "task-card-content" + (summary.cover?.hasPreview ? " has-thumb" : "")
        }
      >
        <div className="task-title-row">
          <CompletionToggle
            done={card.done}
            disabled={preview}
            label={
              card.done
                ? translateText("Вернуть задачу ") + card.title
                : translateText("Завершить задачу ") + card.title
            }
            onToggle={(done) => act("card.update", { id: card.id, done })}
          />
          {preview ? (
            <span className="task-title">{card.title}</span>
          ) : (
            <button
              type="button"
              className="task-title task-open"
              aria-label={translateText("Открыть карточку ") + card.title}
            >
              {card.title}
            </button>
          )}
        </div>
        {(summary.hasIndicators ||
          summary.labels.length > 0 ||
          summary.cover?.hasPreview) && (
          <div className="task-indicators">
            {summary.hasDescription && (
              <span
                className="desc-icon"
                title={translateText("Есть описание")}
              >
                <AlignLeft size={18} />
              </span>
            )}
            {summary.labels.map((l) => (
              <span
                className={"label-fill label-" + l.color}
                key={l.id}
                title={l.title}
              >
                {l.title}
              </span>
            ))}
            {card.due && (
              <span
                className={
                  "due-chip " +
                  (card.done
                    ? "due-done"
                    : summary.overdue
                      ? "due-overdue"
                      : summary.dueSoon
                        ? "due-soon"
                        : "")
                }
              >
                <CalendarDays size={14} />
                {shortDate(card.due, data.settings.language)}
              </span>
            )}
            {summary.checklistTotal > 0 && (
              <span
                className={
                  summary.checklistDone === summary.checklistTotal
                    ? "check-complete"
                    : ""
                }
                title={translateText("Чек-лист")}
              >
                <CheckSquare size={13} />
                {summary.checklistDone}/{summary.checklistTotal}
              </span>
            )}
            {summary.attachmentCount > 0 && (
              <span title={translateText("Вложения")}>
                <Paperclip size={13} />
                {summary.attachmentCount}
              </span>
            )}
          </div>
        )}
      </div>
    </>
  );
}
