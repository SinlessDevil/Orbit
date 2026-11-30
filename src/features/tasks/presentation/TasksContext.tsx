// Tasks context: the committed snapshot plus commands, provided by App to Tasks views.
import { createContext, useContext } from "react";
import type { Snapshot } from "../../../shared/types";
import type { TasksCommandInput, TasksCommandName } from "../contracts";
import type { AskOptions } from "../../../app/presentation/interactions";
export type { AskOptions } from "../../../app/presentation/interactions";
export interface WorkspaceContextValue {
  data: Snapshot;
  act: <K extends TasksCommandName>(
    op: K,
    payload: TasksCommandInput<K>,
  ) => Promise<Snapshot | null>;
  files: (fn: () => Promise<Snapshot | null>) => Promise<Snapshot | null>;
  ask: (options: AskOptions) => Promise<string | null>;
  notify: (message: string) => void;
  openCard: (id: string) => void;
}
export const WorkspaceContext = createContext<WorkspaceContextValue | null>(
  null,
);
export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("Рабочее пространство не загружено");
  return value;
}
