// Drag and drop for the board: sensors, collision rules (lists vs cards) and
// translating a drop into list.move / card.move commands.
import { useState } from "react";
import {
  closestCenter,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useWorkspace } from "../../presentation/TasksContext";
import { activeCards, activeLists } from "../../presentation/boardSelectors";
import { dropIndex } from "../../domain/ordering";

export function useBoardDnd(boardId: string) {
  const { data, act } = useWorkspace();
  const [drag, setDrag] = useState<{ kind: string; id: string } | null>(null);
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
      const index = activeLists(data, boardId).findIndex(
        (l) => l.id === o?.listId,
      );
      if (index >= 0) void act("list.move", { id: a.listId, index });
    } else if (a?.kind === "card" && o?.listId) {
      const target = activeCards(data, o.listId).map((c) => c.id);
      void act("card.move", {
        id: a.cardId,
        listId: o.listId,
        index: dropIndex(target, a.cardId, o.cardId ?? null),
      });
    }
  };
  const draggingCard =
    drag?.kind === "card" ? data.cards.find((c) => c.id === drag.id) : null;
  const draggingTitle =
    drag?.kind === "card"
      ? (data.cards.find((c) => c.id === drag.id)?.title ?? null)
      : drag?.kind === "list"
        ? (data.lists.find((l) => l.id === drag.id)?.title ?? null)
        : null;
  return {
    sensors,
    collision,
    finish,
    start: (e: DragStartEvent) => {
      const d = e.active.data.current;
      if (d) setDrag({ kind: d.kind, id: d.cardId || d.listId });
    },
    cancel: () => setDrag(null),
    draggingTitle,
  };
}
