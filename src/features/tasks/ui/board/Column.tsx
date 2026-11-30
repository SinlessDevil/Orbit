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
import type { BoardList, Card } from "../../../../shared/types";
import { useTranslator as useT } from "../../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../../presentation/TasksContext";
import { CardTile } from "./CardTile";
import { NewCardForm } from "./NewCardForm";

export function Column({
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
  const [adding, setAdding] = useState(false);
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
        <button type="button" className="column-name" onClick={rename}>
          {list.title}
        </button>
        <span className="column-count">{cards.length}</span>
        <details className="popover column-menu">
          <summary aria-label={translateText("Меню колонки ") + list.title}>
            <MoreHorizontal size={18} />
          </summary>
          <div className="popover-panel">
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
        <NewCardForm
          listId={list.id}
          listTitle={list.title}
          onDone={() => setAdding(false)}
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
      )}
    </section>
  );
}
