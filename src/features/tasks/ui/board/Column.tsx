import { InlineTitle } from "./InlineTitle";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Popover } from "../../../../app/presentation/Popover";
// A list on the board: header with menu, sortable cards, add-card footer.
import { useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  GripVertical,
  LayoutTemplate,
  MoreHorizontal,
  Plus,
} from "lucide-react";
import type { BoardList, Card } from "../../model";
import { useTranslator as useT } from "../../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../../presentation/TasksContext";
import { CardTile } from "./CardTile";
import { NewCardForm } from "./NewCardForm";

export function Column({
  list,
  cards,
  onTemplates,
  disabled = false,
  filtered = false,
  total,
  draggingId,
}: {
  list: BoardList;
  cards: Card[];
  onTemplates: () => void;
  disabled?: boolean;
  /** A board filter hides some cards; new ones may not show. */
  filtered?: boolean;
  total: number;
  draggingId?: string;
}) {
  const translateText = useT();
  const { act, ask } = useWorkspace();
  const [adding, setAdding] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const rename = async () => {
    const title = await ask({
      title: translateText("Переименовать колонку"),
      label: translateText("Название"),
      initial: list.title,
    });
    if (title) await act("list.update", { id: list.id, title });
  };
  const sortable = useSortable({
    id: "list:" + list.id,
    disabled,
    data: { kind: "list", listId: list.id },
  });
  const drop = useDroppable({
    id: "drop:" + list.id,
    disabled: disabled || collapsed,
    data: { kind: "container", listId: list.id },
  });
  return (
    <section
      className={
        "board-column " +
        (drop.isOver ? "drop-target " : "") +
        (sortable.isDragging || draggingId === list.id
          ? "list-drag-source"
          : "")
      }
      ref={sortable.setNodeRef}
      style={{
        transform: CSS.Transform.toString(sortable.transform),
        transition: sortable.transition,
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
          className="icon-button collapse-list"
          aria-expanded={!collapsed}
          aria-label={translateText(
            collapsed ? "Развернуть колонку" : "Свернуть колонку",
          )}
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
        </button>
        <InlineTitle
          title={list.title}
          label={translateText("Название колонки")}
          onSave={(title) => act("list.update", { id: list.id, title })}
        />
        <span className="column-count">
          {cards.length === total ? total : cards.length + "/" + total}
        </span>
        <Popover
          className="column-menu"
          ariaLabel={translateText("Меню колонки ") + list.title}
          label={<MoreHorizontal size={18} />}
        >
          <button type="button" onClick={rename}>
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
        </Popover>
      </header>
      <div hidden={collapsed} className="column-cards" ref={drop.setNodeRef}>
        <SortableContext
          items={cards.map((c) => "card:" + c.id)}
          strategy={verticalListSortingStrategy}
        >
          {cards.map((card) => (
            <CardTile
              key={card.id}
              card={card}
              listId={list.id}
              disabled={disabled}
              dragging={draggingId === card.id}
            />
          ))}
        </SortableContext>
        {!cards.length && (
          <div className="column-empty">
            {translateText(
              total ? "Карточки скрыты фильтром" : "Здесь пока нет карточек",
            )}
          </div>
        )}
      </div>
      {!collapsed &&
        (adding ? (
          <NewCardForm
            listId={list.id}
            listTitle={list.title}
            filtered={filtered}
            onDone={() => {
              const canvas =
                document.querySelector<HTMLElement>(".board-canvas");
              const left = canvas?.scrollLeft || 0;
              setAdding(false);
              requestAnimationFrame(() => {
                sortable.node.current
                  ?.querySelector<HTMLButtonElement>(".add-card")
                  ?.focus({ preventScroll: true });
                if (canvas) canvas.scrollLeft = left;
              });
            }}
          />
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
        ))}
    </section>
  );
}
