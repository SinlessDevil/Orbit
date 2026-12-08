import { useEffect, useRef, useState } from "react";
import {
  closestCenter,
  pointerWithin,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useWorkspace } from "../../presentation/TasksContext";
import { activeCards, activeLists } from "../../presentation/boardSelectors";
import {
  moveInOrder,
  sameBoardOrder,
  type BoardOrder,
} from "../../domain/ordering";
import { useTranslator } from "../../../../platform/localization/presentation/LanguageProvider";

type Drag = { kind: string; id: string; width: number };
/** A move back to the previous order sooner than this is a layout echo. */
const FLIP_BACK_MS = 50;

/** A pointer in the gap between two cards of a list means the card below it.
 *  The list itself is the container droppable, and dnd-kit takes the scroll
 *  containers for autoscroll from the ancestors of the hovered node, without
 *  the node itself: resolving gaps to the container would stop scrolling a
 *  long list each time a gap passes under a still pointer. Below the last
 *  card the container stays the target (drop at the end). */
function cardBelowPointer(
  args: Parameters<CollisionDetection>[0],
  containerId: string | number,
) {
  const pointer = args.pointerCoordinates;
  const listId = args.droppableContainers.find((d) => d.id === containerId)
    ?.data.current?.listId;
  if (!pointer || !listId) return null;
  let best: { id: string | number; top: number } | null = null;
  for (const d of args.droppableContainers) {
    if (d.data.current?.kind !== "card" || d.data.current.listId !== listId)
      continue;
    const rect = args.droppableRects.get(d.id);
    if (rect && rect.top >= pointer.y && (!best || rect.top < best.top))
      best = { id: d.id, top: rect.top };
  }
  return best && { id: best.id };
}

/** Temporary presentation order; one command on drop, none on cancellation. */
export function useBoardDnd(boardId: string) {
  const { data, act } = useWorkspace();
  const t = useTranslator();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [projection, setProjection] = useState<BoardOrder | null>(null);
  const projected = useRef<BoardOrder | null>(null);
  const [saving, setSaving] = useState(false);
  const [listOrder, setListOrder] = useState<string[] | null>(null);
  const settling = useRef(false);
  const activeGesture = useRef(false);
  // The order before the current one and when it changed: a move that only
  // undoes the last one within a frame or two comes from the layout shifting
  // under a still pointer, not from the user, and is skipped.
  const previous = useRef<{ order: BoardOrder | null; at: number }>({
    order: null,
    at: 0,
  });
  const update = (value: BoardOrder | null) => {
    previous.current = { order: projected.current, at: performance.now() };
    projected.current = value;
    setProjection(value);
  };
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
    if (!args.pointerCoordinates)
      return closestCenter({ ...args, droppableContainers: containers });
    const hits = pointerWithin({ ...args, droppableContainers: containers });
    const cards = hits.filter((hit) => String(hit.id).startsWith("card:"));
    if (cards.length) return cards;
    const gap = hits.length ? cardBelowPointer(args, hits[0].id) : null;
    return gap ? [gap] : hits;
  };
  const cancel = () => {
    if (!settling.current) {
      activeGesture.current = false;
      setDrag(null);
      update(null);
    }
  };
  useEffect(() => {
    window.addEventListener("blur", cancel);
    return () => window.removeEventListener("blur", cancel);
  }, []);
  const start = (e: DragStartEvent) => {
    const d = e.active.data.current;
    if (!d || settling.current) return;
    activeGesture.current = true;
    update(
      Object.fromEntries(
        activeLists(data, boardId).map((l) => [
          l.id,
          activeCards(data, l.id).map((c) => c.id),
        ]),
      ),
    );
    setDrag({
      kind: d.kind,
      id: d.cardId || d.listId,
      width: e.active.rect.current.initial?.width || 337,
    });
  };
  const over = (e: DragOverEvent) => {
    const { active, over } = e;
    if (!over || active.data.current?.kind !== "card" || active.id === over.id)
      return;
    const current = projected.current;
    const targetList = over.data.current?.listId as string | undefined;
    if (!current || !targetList) return;
    const rect = active.rect.current.translated;
    const next = moveInOrder(
      current,
      active.data.current.cardId as string,
      targetList,
      (over.data.current?.cardId as string | undefined) ?? null,
      Boolean(rect && rect.top > over.rect.top + over.rect.height / 2),
    );
    if (next === current) return;
    const { order, at } = previous.current;
    if (
      order &&
      performance.now() - at < FLIP_BACK_MS &&
      sameBoardOrder(next, order)
    )
      return;
    update(next);
  };
  const finish = async (e: DragEndEvent) => {
    const d = e.active.data.current;
    if (!activeGesture.current) return;
    activeGesture.current = false;
    if (!e.over || !d) {
      cancel();
      return;
    }
    settling.current = true;
    setSaving(true);
    if (d.kind === "list") {
      const index = activeLists(data, boardId).findIndex(
        (l) => l.id === e.over?.data.current?.listId,
      );
      if (index >= 0 && e.active.id !== e.over.id) {
        const order = activeLists(data, boardId)
          .map((l) => l.id)
          .filter((id) => id !== d.listId);
        order.splice(index, 0, d.listId);
        setListOrder(order);
        await act("list.move", { id: d.listId, index });
      }
    } else {
      const listId = Object.keys(projected.current || {}).find((l) =>
        projected.current![l].includes(d.cardId),
      );
      if (listId) {
        const index = projected.current![listId].indexOf(d.cardId);
        const original = activeCards(data, listId).findIndex(
          (c) => c.id === d.cardId,
        );
        if (original !== index || listId !== d.listId)
          await act("card.move", { id: d.cardId, listId, index });
      }
    }
    settling.current = false;
    setListOrder(null);
    setSaving(false);
    setDrag(null);
    update(null);
  };
  return {
    sensors,
    collision,
    start,
    over,
    finish,
    cancel,
    drag,
    saving,
    projection,
    listOrder,
    announcements: {
      onDragStart: () =>
        t("Объект захвачен. Стрелки меняют позицию, Escape отменяет."),
      onDragOver: (e: DragOverEvent) =>
        e.over
          ? t("Место вставки") +
            ": " +
            (data.lists.find((l) => l.id === e.over?.data.current?.listId)
              ?.title || "")
          : t("Вне области перемещения"),
      onDragEnd: () => t("Перемещение завершено"),
      onDragCancel: () => t("Перемещение отменено"),
    },
  };
}
