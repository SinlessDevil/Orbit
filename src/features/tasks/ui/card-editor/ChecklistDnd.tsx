// Checklist drag and drop: the shared DndContext that lets items move within
// and between checklists, the sortable item row and the optimistic checkbox.
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCenter,
} from "@dnd-kit/core";
import { useSortable, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslator as useT } from "../../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../../presentation/TasksContext";

/**
 * Shows the toggled state immediately while the command is in flight, then
 * follows the committed snapshot again (reverting if the command failed).
 */
export function ItemCheckbox({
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

export function SortableCheckItem({
  id,
  checklistId,
  title,
  done,
  children,
}: {
  id: string;
  checklistId: string;
  title: string;
  done: boolean;
  children: ReactNode;
}) {
  const t = useT();
  const sortable = useSortable({
    id: "item:" + id,
    data: { itemId: id, checklistId },
  });
  return (
    <div
      ref={sortable.setNodeRef}
      className={"check-item " + (done ? "done" : "")}
      style={{
        transform: CSS.Transform.toString(sortable.transform),
        transition: sortable.transition,
        opacity: sortable.isDragging ? 0.35 : 1,
      }}
    >
      <button
        type="button"
        className="icon-button item-drag"
        aria-label={t("Переместить пункт ") + title}
        {...sortable.attributes}
        {...sortable.listeners}
      >
        <GripVertical size={13} />
      </button>
      {children}
    </div>
  );
}

export function ChecklistsDragArea({ children }: { children: ReactNode }) {
  const { data, act } = useWorkspace();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 7 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={(e) => {
        const source = e.active.data.current,
          target = e.over?.data.current;
        if (
          !source?.itemId ||
          !target?.checklistId ||
          e.active.id === e.over?.id
        )
          return;
        const ids = data.items
          .filter((i) => i.checklistId === target.checklistId)
          .sort((a, b) => a.position - b.position)
          .map((i) => i.id);
        void act("item.move", {
          id: source.itemId,
          checklistId: target.checklistId,
          index: target.itemId
            ? Math.max(0, ids.indexOf(target.itemId))
            : ids.length,
        });
      }}
    >
      {children}
    </DndContext>
  );
}
