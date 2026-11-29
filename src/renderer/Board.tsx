import { useT } from "./i18n";
import { useState } from "react";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  DragOverlay,
  closestCenter,
  pointerWithin,
  closestCorners,
  useDroppable,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  horizontalListSortingStrategy,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Plus,
  MoreHorizontal,
  GripVertical,
  Check,
  CheckSquare,
  AlignLeft,
  Paperclip,
  CalendarDays,
  LayoutTemplate,
  X,
} from "lucide-react";
import type { Card, BoardList } from "../shared/types";
import { useWorkspace, media, shortDate, docText } from "./context";
export function BoardCanvas({
  boardId,
  search,
  status,
  labelId,
  onTemplates,
}: {
  boardId: string;
  search: string;
  status: string;
  labelId: string;
  onTemplates: (listId: string) => void;
}) {
  const translateText = useT();
  const { data, act, ask } = useWorkspace(),
    [drag, setDrag] = useState<{
      kind: string;
      id: string;
    } | null>(null);
  const lists = data.lists.filter((l) => l.boardId === boardId && !l.archived);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 7 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const collision: CollisionDetection = (args) => {
    const kind = args.active.data.current?.kind;
    const containers = args.droppableContainers.filter((d) =>
      kind === "list"
        ? d.data.current?.kind === "list"
        : ["card", "container"].includes(d.data.current?.kind),
    );
    if (kind === "list")
      return closestCenter({ ...args, droppableContainers: containers });
    const hits = pointerWithin({ ...args, droppableContainers: containers });
    const cards = hits.filter((h) => String(h.id).startsWith("card:"));
    return cards.length
      ? cards
      : hits.length
        ? hits
        : closestCorners({ ...args, droppableContainers: containers });
  };
  const finish = (e: DragEndEvent) => {
    setDrag(null);
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const a = active.data.current,
      o = over.data.current;
    if (a?.kind === "list") {
      const index = lists.findIndex((l) => l.id === o?.listId);
      if (index >= 0) void act("list.move", { id: a.listId, index });
    } else if (a?.kind === "card" && o?.listId) {
      const target = data.cards.filter(
        (c) => c.listId === o.listId && !c.archived && !c.isTemplate,
      );
      const index = o.cardId
        ? target.findIndex((c) => c.id === o.cardId)
        : target.filter((c) => c.id !== a.cardId).length;
      void act("card.move", {
        id: a.cardId,
        listId: o.listId,
        index: Math.max(0, index),
      });
    }
  };
  const matches = (c: Card) =>
    (status === "all" || (status === "done" ? c.done : !c.done)) &&
    (!labelId ||
      data.cardLabels.some(
        (cl) => cl.cardId === c.id && cl.labelId === labelId,
      )) &&
    (!search ||
      [c.title, docText(c.description)]
        .join(" ")
        .toLocaleLowerCase()
        .includes(search.toLocaleLowerCase()));
  const draggingCard =
    drag?.kind === "card" ? data.cards.find((c) => c.id === drag.id) : null;
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={(e) => {
        const d = e.active.data.current;
        if (d) setDrag({ kind: d.kind, id: d.cardId || d.listId });
      }}
      onDragEnd={finish}
      onDragCancel={() => setDrag(null)}
    >
      <div className="board-canvas">
        <SortableContext
          items={lists.map((l) => "list:" + l.id)}
          strategy={horizontalListSortingStrategy}
        >
          {lists.map((list) => (
            <Column
              key={list.id}
              list={list}
              cards={data.cards.filter(
                (c) =>
                  c.listId === list.id &&
                  !c.archived &&
                  !c.isTemplate &&
                  matches(c),
              )}
              onTemplates={() => onTemplates(list.id)}
            />
          ))}
        </SortableContext>
        <button
          type="button"
          className="add-column"
          onClick={async () => {
            const title = await ask({
              title: translateText("Новая колонка"),
              label: translateText("Название колонки"),
            });
            if (title) await act("list.create", { boardId, title });
          }}
        >
          <Plus size={17} />
          {translateText("Добавить колонку")}
        </button>
      </div>
      <DragOverlay>
        {draggingCard ? (
          <div className="drag-preview">{draggingCard.title}</div>
        ) : drag?.kind === "list" ? (
          <div className="drag-preview">
            {data.lists.find((l) => l.id === drag.id)?.title}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
function Column({
  list,
  cards,
  onTemplates,
}: {
  list: BoardList;
  cards: Card[];
  onTemplates: () => void;
}) {
  const translateText = useT();
  const { act, ask } = useWorkspace();
  const [adding, setAdding] = useState(false),
    [title, setTitle] = useState("");
  const sortable = useSortable({
    id: "list:" + list.id,
    data: { kind: "list", listId: list.id },
  });
  const drop = useDroppable({
    id: "drop:" + list.id,
    data: { kind: "container", listId: list.id },
  });
  return (
    <section
      className={"board-column " + (drop.isOver ? "drop-target" : "")}
      ref={sortable.setNodeRef}
      style={{
        transform: CSS.Transform.toString(sortable.transform),
        transition: sortable.transition,
        opacity: sortable.isDragging ? 0.35 : 1,
      }}
      aria-label={translateText("Колонка ") + list.title}
    >
      <header>
        <button
          type="button"
          className="column-drag icon-button"
          aria-label={translateText("Переместить колонку ") + list.title}
          {...sortable.attributes}
          {...sortable.listeners}
        >
          <GripVertical size={15} />
        </button>
        <button
          type="button"
          className="column-name"
          onClick={async () => {
            const title = await ask({
              title: translateText("Переименовать колонку"),
              label: translateText("Название"),
              initial: list.title,
            });
            if (title) await act("list.update", { id: list.id, title });
          }}
        >
          {list.title}
        </button>
        <span className="column-count">{cards.length}</span>
        <details className="popover column-menu">
          <summary aria-label={translateText("Меню колонки ") + list.title}>
            <MoreHorizontal size={18} />
          </summary>
          <div className="popover-panel">
            <button
              type="button"
              onClick={async () => {
                const title = await ask({
                  title: translateText("Переименовать колонку"),
                  label: translateText("Название"),
                  initial: list.title,
                });
                if (title) await act("list.update", { id: list.id, title });
              }}
            >
              {translateText("Переименовать")}
            </button>
            <button
              type="button"
              onClick={() => {
                setAdding(true);
              }}
            >
              {translateText("Добавить карточку")}
            </button>
            <button type="button" onClick={onTemplates}>
              {translateText("Создать из шаблона")}
            </button>
            <hr />
            <button
              type="button"
              onClick={async () => {
                if (
                  await ask({
                    title: translateText("Архивировать колонку?"),
                    description: translateText(
                      "Карточки сохранятся. Колонку можно будет восстановить из архива.",
                    ),
                    confirm: true,
                    submit: translateText("В архив"),
                  })
                )
                  await act("list.update", { id: list.id, archived: true });
              }}
            >
              {translateText("Отправить в архив")}
            </button>
          </div>
        </details>
      </header>
      <div className="column-cards" ref={drop.setNodeRef}>
        <SortableContext
          items={cards.map((c) => "card:" + c.id)}
          strategy={verticalListSortingStrategy}
        >
          {cards.map((card) => (
            <CardTile key={card.id} card={card} />
          ))}
        </SortableContext>
        {!cards.length && (
          <div className="column-empty">
            {translateText("Здесь пока нет карточек")}
          </div>
        )}
      </div>
      {adding ? (
        <form
          className="new-card"
          onSubmit={async (e) => {
            e.preventDefault();
            if (title.trim()) {
              await act("card.create", { listId: list.id, title });
              setTitle("");
            }
          }}
        >
          <textarea
            aria-label={
              translateText("Название новой карточки в ") + list.title
            }
            autoFocus
            value={title}
            maxLength={200}
            placeholder={translateText("Что нужно сделать?")}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setAdding(false);
                setTitle("");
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
                setAdding(false);
                setTitle("");
              }}
            >
              <X size={18} />
            </button>
          </div>
        </form>
      ) : (
        <footer>
          <button
            type="button"
            className="add-card"
            onClick={() => setAdding(true)}
          >
            <Plus size={16} />
            {translateText("Добавить карточку")}
          </button>
          <button
            type="button"
            className="icon-button template-add"
            aria-label={translateText("Создать из шаблона в ") + list.title}
            onClick={onTemplates}
          >
            <LayoutTemplate size={15} />
          </button>
        </footer>
      )}
    </section>
  );
}
function CardTile({ card }: { card: Card }) {
  const translateText = useT();
  const { data, act, openCard } = useWorkspace();
  const sortable = useSortable({
    id: "card:" + card.id,
    data: { kind: "card", cardId: card.id, listId: card.listId },
  });
  const attachments = data.attachments.filter((a) => a.cardId === card.id),
    cover = attachments.find((a) => a.id === card.coverId),
    checks = data.checklists.filter((c) => c.cardId === card.id),
    items = data.items.filter((i) =>
      checks.some((c) => c.id === i.checklistId),
    ),
    done = items.filter((i) => i.done).length,
    labels = data.cardLabels
      .filter((c) => c.cardId === card.id)
      .map((c) => data.labels.find((l) => l.id === c.labelId))
      .filter(Boolean);
  const due = card.due ? new Date(card.due + "T23:59:59") < new Date() : false;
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
      {cover?.hasPreview && (
        <img
          className="task-cover"
          src={media(cover.blobHash)}
          alt=""
          loading="lazy"
          draggable={false}
        />
      )}
      <div className="task-card-content">
        {labels.length > 0 && (
          <div className="task-labels">
            {labels.map((l) => (
              <span className={"label-fill label-" + l!.color} key={l!.id}>
                {l!.title}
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
        {(docText(card.description).trim() ||
          items.length > 0 ||
          attachments.length > 0 ||
          card.due) && (
          <div className="task-indicators">
            {card.due && (
              <span
                className={
                  "due-chip " +
                  (card.done ? "due-done" : due ? "due-overdue" : "")
                }
              >
                <CalendarDays size={12} />
                {shortDate(card.due, data.settings.language)}
              </span>
            )}
            {docText(card.description).trim() && (
              <span title={translateText("Есть описание")}>
                <AlignLeft size={13} />
              </span>
            )}
            {items.length > 0 && (
              <span
                className={done === items.length ? "check-complete" : ""}
                title={translateText("Чек-лист")}
              >
                <CheckSquare size={12} />
                {done}/{items.length}
              </span>
            )}
            {attachments.length > 0 && (
              <span title={translateText("Вложения")}>
                <Paperclip size={12} />
                {attachments.length}
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
