// One card on the board: cover, labels, completion toggle and indicators.
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlignLeft,
  CalendarDays,
  Check,
  CheckSquare,
  Paperclip,
} from "lucide-react";
import type { Card } from "../../../../shared/types";
import { useTranslator as useT } from "../../../../platform/localization/presentation/LanguageProvider";
import { mediaUrl as media } from "../../../../platform/files/presentation/media";
import { formatShortDate as shortDate } from "../../../../platform/localization/format";
import { useWorkspace } from "../../presentation/TasksContext";
import { cardSummary } from "../../presentation/cardSelectors";

export function CardTile({ card }: { card: Card }) {
  const translateText = useT();
  const { data, act, openCard } = useWorkspace();
  const sortable = useSortable({
    id: "card:" + card.id,
    data: { kind: "card", cardId: card.id, listId: card.listId },
  });
  const summary = cardSummary(data, card, new Date());
  return (
    <article
      className={"task-card " + (card.done ? "task-done" : "")}
      data-card-id={card.id}
      ref={sortable.setNodeRef}
      style={{
        transform: CSS.Transform.toString(sortable.transform),
        transition: sortable.transition,
        opacity: sortable.isDragging ? 0.25 : 1,
      }}
      {...sortable.attributes}
      {...sortable.listeners}
      role="button"
      tabIndex={0}
      aria-label={translateText("Открыть карточку ") + card.title}
      onClick={() => openCard(card.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) {
          e.preventDefault();
          openCard(card.id);
        }
      }}
    >
      {summary.cover?.hasPreview && (
        <img
          className="task-cover"
          src={media(summary.cover.blobHash)}
          alt=""
          loading="lazy"
          draggable={false}
        />
      )}
      <div className="task-card-content">
        {summary.labels.length > 0 && (
          <div className="task-labels">
            {summary.labels.map((l) => (
              <span className={"label-fill label-" + l.color} key={l.id}>
                {l.title}
              </span>
            ))}
          </div>
        )}
        <div className="task-title-row">
          <button
            type="button"
            className={"completion " + (card.done ? "checked" : "")}
            aria-label={
              card.done
                ? translateText("Вернуть задачу ") + card.title
                : translateText("Завершить задачу ") + card.title
            }
            aria-pressed={card.done}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              void act("card.update", { id: card.id, done: !card.done });
            }}
          >
            {card.done && <Check size={11} />}
          </button>
          <span className="task-title">{card.title}</span>
        </div>
        {summary.hasIndicators && (
          <div className="task-indicators">
            {card.due && (
              <span
                className={
                  "due-chip " +
                  (card.done
                    ? "due-done"
                    : summary.overdue
                      ? "due-overdue"
                      : "")
                }
              >
                <CalendarDays size={12} />
                {shortDate(card.due, data.settings.language)}
              </span>
            )}
            {summary.hasDescription && (
              <span title={translateText("Есть описание")}>
                <AlignLeft size={13} />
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
                <CheckSquare size={12} />
                {summary.checklistDone}/{summary.checklistTotal}
              </span>
            )}
            {summary.attachmentCount > 0 && (
              <span title={translateText("Вложения")}>
                <Paperclip size={12} />
                {summary.attachmentCount}
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
