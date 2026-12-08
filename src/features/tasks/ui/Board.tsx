import { createPortal } from "react-dom";
import { useReducedMotion } from "../../../app/presentation/useReducedMotion";
import { CardFace } from "./board/CardTile";
import { ListComposer } from "./board/ListComposer";
import { useBoardViewport } from "./board/useBoardViewport";
// Board canvas: sortable lists with cards, the add-column button and the drag overlay.
import { DndContext, DragOverlay } from "@dnd-kit/core";
import {
  SortableContext,
  horizontalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { useWorkspace } from "../presentation/TasksContext";
import {
  activeCards,
  activeLists,
  visibleCards,
  visibleInOrder,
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
  const { data, act, ask } = useWorkspace();

  const dnd = useBoardDnd(boardId);
  // While a list move is saved; an agent may archive a list meanwhile.
  const lists = dnd.listOrder
    ? dnd.listOrder.flatMap((id) => data.lists.filter((l) => l.id === id))
    : activeLists(data, boardId);
  const viewport = useBoardViewport(boardId);
  const reducedMotion = useReducedMotion();
  const filter = { search, status, labelId };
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
                dnd.projection
                  ? visibleInOrder(data, dnd.projection[list.id], filter)
                  : visibleCards(data, list.id, filter)
              }
              total={activeCards(data, list.id).length}
              disabled={dnd.saving}
              filtered={filtered}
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
                  // The default hides the source; keep both cards and lists readable.
                  sideEffects: () => {},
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
