import { createPortal } from "react-dom";
import { useReducedMotion } from "../../../app/presentation/useReducedMotion";
import { CardFace } from "./board/CardTile";
import { ListComposer } from "./board/ListComposer";
import { useBoardViewport } from "./board/useBoardViewport";
// Board canvas: sortable lists with cards, the add-column button and the drag overlay.
import {
  DndContext,
  DragOverlay,
  defaultDropAnimationSideEffects,
} from "@dnd-kit/core";
import {
  SortableContext,
  horizontalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { useTranslator as useT } from "../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../presentation/TasksContext";
import {
  activeCards,
  activeLists,
  visibleCards,
} from "../presentation/boardSelectors";
import { Column } from "./board/Column";
import { useBoardDnd } from "./board/useBoardDnd";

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
  const { data, act, ask } = useWorkspace();

  const dnd = useBoardDnd(boardId);
  const lists = dnd.listOrder
    ? dnd.listOrder.map((id) => data.lists.find((l) => l.id === id)!)
    : activeLists(data, boardId);
  const viewport = useBoardViewport(boardId);
  const reducedMotion = useReducedMotion();
  const filtered = Boolean(search || status !== "all" || labelId);
  const card = data.cards.find((c) => c.id === dnd.drag?.id);
  const dragList = lists.find((l) => l.id === dnd.drag?.id);
  return (
    <DndContext
      sensors={dnd.sensors}
      collisionDetection={dnd.collision}
      onDragStart={dnd.start}
      onDragOver={dnd.over}
      accessibility={{ announcements: dnd.announcements }}
      autoScroll={{ threshold: { x: 0.12, y: 0.15 }, acceleration: 10 }}
      onDragEnd={dnd.finish}
      onDragCancel={dnd.cancel}
    >
      {filtered && (
        <p className="filter-notice">
          {translateText(
            "Фильтр включён. Для перемещения используйте меню карточки или сбросьте фильтры.",
          )}
        </p>
      )}
      <div ref={viewport} className="board-canvas" aria-busy={dnd.saving}>
        <SortableContext
          items={lists.map((l) => "list:" + l.id)}
          strategy={horizontalListSortingStrategy}
        >
          {lists.map((list) => (
            <Column
              key={list.id}
              list={list}
              cards={
                !filtered && dnd.projection
                  ? dnd.projection[list.id].map((id) =>
                      data.cards.find((c) => c.id === id)!,
                    )
                  : visibleCards(data, list.id, { search, status, labelId })
              }
              total={activeCards(data, list.id).length}
              disabled={filtered || dnd.saving}
              draggingId={dnd.drag?.id}
              onTemplates={() => onTemplates(list.id)}
            />
          ))}
        </SortableContext>
        <ListComposer key={boardId} boardId={boardId} />
      </div>
      {createPortal(
        <DragOverlay
          dropAnimation={
            reducedMotion
              ? null
              : {
                  duration: 180,
                  easing: "cubic-bezier(0.2, 0, 0, 1)",
                  sideEffects: (args) => {
                    // dnd-kit's default hides the entire source during drop.
                    // Keep columns readable; cards retain their usual behavior.
                    if (args.active.node.classList.contains("board-column"))
                      return;
                    return defaultDropAnimationSideEffects({
                      styles: { active: { opacity: "0" } },
                    })(args);
                  },
                }
          }
        >
          {dnd.drag && (
            <div
              className="drag-preview"
              style={{ width: dnd.drag.width }}
              aria-hidden="true"
            >
              {card ? (
                <CardFace card={card} preview />
              ) : (
                dragList && (
                  <>
                    <strong>{dragList.title}</strong>
                    {activeCards(data, dragList.id)
                      .slice(0, 4)
                      .map((c) => (
                        <div className="task-card" key={c.id}>
                          <CardFace card={c} preview />
                        </div>
                      ))}
                  </>
                )
              )}
            </div>
          )}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}
