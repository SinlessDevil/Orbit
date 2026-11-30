// Wires the Tasks system onto an open database (runs Tasks migrations).
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { TasksService } from "../application/TasksService";
import { SqliteTasksRepository } from "./SqliteTasksRepository";

export function createTasksService(db: DatabaseSync): TasksService {
  return new TasksService(new SqliteTasksRepository(db), {
    id: randomUUID,
    now: () => new Date().toISOString(),
  });
}
