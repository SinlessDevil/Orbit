// Every Tasks command handler, grouped by area. The TaskHandlers type makes
// a missing or misspelled command a compile error.
import type { TaskHandlers } from "./context";
import { boardCommands } from "./boards";
import { cardCommands } from "./cards";
import { checklistCommands } from "./checklists";

export const taskHandlers: TaskHandlers = {
  ...boardCommands,
  ...cardCommands,
  ...checklistCommands,
};
