// A section of notes (pinned, others, archive, trash) with drag-to-reorder.
// Order is committed through notes.reorder; the drag itself is View state.
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useState } from "react";
import type { Note } from "../contracts";
import { useNotesModel } from "../presentation/NotesProvider";
import { NoteCard } from "./NoteCard";

function SortableNote({ note, disabled }: { note: Note; disabled: boolean }) {
  const s = useSortable({ id: note.id, disabled });
  return (
    <div ref={s.setNodeRef} className="note-slot">
      <NoteCard
        note={note}
        dragging={s.isDragging}
        dragStyle={{
          transform: CSS.Translate.toString(s.transform),
          transition: s.transition,
        }}
        dragProps={{ ...s.attributes, ...s.listeners }}
      />
    </div>
  );
}

export function NoteGrid({
  title,
  notes,
  sortable,
}: {
  title?: string;
  notes: Note[];
  /** Off while searching: a filtered subset has no meaningful order. */
  sortable: boolean;
}) {
  const vm = useNotesModel();
  // Optimistic order while the reorder command is in flight.
  const [order, setOrder] = useState<string[] | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      // Enter opens the note; Space picks it up and drops it.
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
    }),
  );
  const ids = notes.map((n) => n.id),
    shown =
      order &&
      order.length === ids.length &&
      order.every((id) => ids.includes(id))
        ? order.map((id) => notes.find((n) => n.id === id)!)
        : notes;
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const current = shown.map((n) => n.id),
      next = arrayMove(
        current,
        current.indexOf(String(active.id)),
        current.indexOf(String(over.id)),
      );
    setOrder(next);
    void vm.actions.reorder(next).finally(() => setOrder(null));
  };
  if (!notes.length) return null;
  return (
    <section className="notes-section" aria-label={title}>
      {title && <h2 className="notes-section-title">{title}</h2>}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
      >
        <SortableContext
          items={shown.map((n) => n.id)}
          strategy={rectSortingStrategy}
        >
          <div className={"notes-grid layout-" + vm.layout}>
            {shown.map((n) => (
              <SortableNote key={n.id} note={n} disabled={!sortable} />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </section>
  );
}
