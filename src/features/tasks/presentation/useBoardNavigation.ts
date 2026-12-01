// Tasks navigation ViewModel: which board and card are open, board filters,
// and board creation. Committed choices (last board) go through commands.
import { useState } from "react";
import type { Snapshot } from "../../../shared/types";
import type { AskOptions } from "../../../app/presentation/interactions";
import type { TasksController } from "./useTasksController";
import type { BoardFilter } from "./boardSelectors";

const NO_FILTER: BoardFilter = { search: "", status: "all", labelId: "" };

export function useBoardNavigation(deps: {
  data: Snapshot | null;
  act: TasksController["act"];
  ask: (options: AskOptions) => Promise<string | null>;
  translate: (message: string) => string;
}) {
  const { data, act, ask, translate } = deps;
  const [boardId, setBoardId] = useState<string | null>(null),
    [cardId, setCardId] = useState<string | null>(null),
    [filter, setFilter] = useState<BoardFilter>(NO_FILTER);

  /** The chosen board if active, otherwise the first active board. */
  const board =
    data?.boards.find((b) => b.id === boardId && !b.archived) ||
    data?.boards.find((b) => !b.archived);

  const changeBoard = (id: string) => {
    setCardId(null);
    setBoardId(id);
    setFilter(NO_FILTER);
    void act("settings.update", { lastBoardId: id });
  };

  const newBoard = async () => {
    const name = await ask({
      title: translate("Новая доска"),
      label: translate("Название доски"),
      initial: "",
      description: translate(
        "Три стартовые колонки можно переименовать или заменить.",
      ),
    });
    if (!name) return;
    const result = await act("board.create", { title: name });
    if (result?.settings.lastBoardId) setBoardId(result.settings.lastBoardId);
  };

  /** Restores navigation from a freshly loaded snapshot (startup, restore). */
  const reset = (snapshot: Snapshot) => {
    setBoardId(snapshot.settings.lastBoardId);
    setCardId(null);
    setFilter(NO_FILTER);
  };

  return {
    board,
    cardId,
    openCard: setCardId,
    closeCard: () => setCardId(null),
    filter,
    updateFilter: (patch: Partial<BoardFilter>) =>
      setFilter((f) => ({ ...f, ...patch })),
    changeBoard,
    newBoard,
    reset,
  };
}
