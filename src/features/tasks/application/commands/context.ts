// Shared pieces of the Tasks command handlers: the context every handler
// gets and the typed table that maps each command name to its handler.
import type { TasksCommand, TasksCommandName } from "../../contracts";
import type { CardEvent } from "../../domain/events";
import type { TasksClock, TasksRepository } from "../ports";

export const NOT_FOUND = "Объект не найден. Возможно, он уже удалён.";

/** Rejects a missing object with an error instead of a silent no-op. */
export function need<T>(value: T | undefined): T {
  if (value === undefined) throw new Error(NOT_FOUND);
  return value;
}

export interface HandlerContext {
  repo: TasksRepository;
  clock: TasksClock;
  /** Appends a typed history entry to a card. */
  event: (cardId: string, event: CardEvent) => void;
}

/** One handler per command; each receives its own validated input type. */
export type TaskHandlers = {
  [K in TasksCommandName]: (
    command: TasksCommand<K>,
    context: HandlerContext,
  ) => void;
};
