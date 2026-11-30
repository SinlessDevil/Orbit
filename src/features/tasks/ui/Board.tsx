// Board canvas: sortable lists with cards, the add-column button and the drag overlay.
import { DndContext, DragOverlay } from "@dnd-kit/core";
import {
  SortableContext,
  horizontalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { useTranslator as useT } from "../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../presentation/TasksContext";
import { activeLists, visibleCards } from "../presentation/boardSelectors";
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

  const lists = activeLists(data, boardId);
  const dnd = useBoardDnd(boardId);
  return (
    <DndContext
      sensors={dnd.sensors}
      collisionDetection={dnd.collision}
      onDragStart={dnd.start}
      onDragEnd={dnd.finish}
      onDragCancel={dnd.cancel}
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
              cards={visibleCards(data, list.id, { search, status, labelId })}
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
        {dnd.draggingTitle !== null && (
          <div className="drag-preview">{dnd.draggingTitle}</div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
