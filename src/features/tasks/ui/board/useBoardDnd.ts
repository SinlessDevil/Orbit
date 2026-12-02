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
import { useTranslator } from "../../../../platform/localization/presentation/LanguageProvider";

type Projection = Record<string, string[]>;
type Drag = { kind: string; id: string; width: number };

/** Temporary presentation order; one command on drop, none on cancellation. */
export function useBoardDnd(boardId: string) {
  const { data, act } = useWorkspace();
  const t = useTranslator();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [projection, setProjection] = useState<Projection | null>(null);
  const projected = useRef<Projection | null>(null);
  const [saving, setSaving] = useState(false);
  const [listOrder, setListOrder] = useState<string[] | null>(null);
  const settling = useRef(false);
  const activeGesture = useRef(false);
  const update = (value: Projection | null) => {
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
    return cards.length ? cards : hits;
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
      width: e.active.rect.current.initial?.width || 332,
    });
  };
  const over = (e: DragOverEvent) => {
    const { active, over } = e;
    if (!over || active.data.current?.kind !== "card" || active.id === over.id)
      return;
    const current = projected.current;
    const targetList = over.data.current?.listId as string | undefined;
    const id = active.data.current.cardId as string;
    if (!current || !targetList || !current[targetList]) return;
    const sourceList = Object.keys(current).find((list) =>
      current[list].includes(id),
    );
    if (!sourceList) return;
    const targetCard = over.data.current?.cardId as string | undefined;
    let index = targetCard
      ? current[targetList].indexOf(targetCard)
      : current[targetList].length;
    if (sourceList !== targetList && targetCard) {
      const rect = active.rect.current.translated;
      if (rect && rect.top > over.rect.top + over.rect.height / 2) index++;
    }
    const next = {
      ...current,
      [sourceList]: current[sourceList].filter((c) => c !== id),
    };
    const target = [...next[targetList]];
    target.splice(Math.min(index, target.length), 0, id);
    next[targetList] = target;
    if (JSON.stringify(next) !== JSON.stringify(current)) update(next);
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
