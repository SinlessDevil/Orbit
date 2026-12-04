// Tasks use cases: validates each command against the public contract, applies
// the rules (handlers in ./commands), and persists through the TasksRepository
// port inside one transaction. No SQL here.
import type { Attachment, Card, Snapshot } from "../model";
import type { ImportedFile } from "../../../platform/files/contracts";
import {
  cardIdSchema,
  isTasksCommandName,
  parseTasksCommand,
  type TasksCommandName,
} from "../contracts";
import type { CardEvent } from "../domain/events";
import type { TasksClock, TasksRepository } from "./ports";
import { taskHandlers } from "./commands";
import { need, type TaskHandlers } from "./commands/context";

export class TasksService {
  constructor(
    private readonly repo: TasksRepository,
    private readonly clock: TasksClock,
  ) {}

  snapshot(): Snapshot {
    return this.repo.snapshot();
  }

  language() {
    return this.repo.language();
  }

  /** Validates and applies one command atomically; returns the new snapshot. */
  apply(operation: string, input: unknown): Snapshot {
    if (!isTasksCommandName(operation)) throw new Error("Неизвестная операция");
    this.repo.transaction(() => this.execute(operation, input));
    return this.repo.snapshot();
  }

  /**
   * Several commands as one transaction (an agent's plan): all apply or none.
   * `run` applies one command and returns the ids it minted, the new item's
   * first; `read` sees the state so far.
   */
  batch<T>(
    work: (
      run: (operation: TasksCommandName, input: unknown) => string[],
      read: () => Snapshot,
    ) => T,
  ): T {
    return this.repo.transaction(() =>
      work(
        (operation, input) => {
          const minted: string[] = [];
          this.execute(operation, input, {
            id: () => {
              const id = this.clock.id();
              minted.push(id);
              return id;
            },
            now: () => this.clock.now(),
          });
          return minted;
        },
        () => this.repo.snapshot(),
      ),
    );
  }

  requireCard(cardId: unknown): Card {
    return need(this.repo.findCard(cardIdSchema.parse(cardId)));
  }

  requireAttachment(attachmentId: unknown): Attachment {
    return need(this.repo.findAttachment(cardIdSchema.parse(attachmentId)));
  }

  /** Links an ingested file to a card; the first image becomes the cover. */
  addAttachment(cardId: string, file: ImportedFile) {
    const card = this.requireCard(cardId);
    if (this.repo.hasAttachmentBlob(card.id, file.hash)) return;
    this.repo.transaction(() => {
      const id = this.clock.id();
      this.repo.insertAttachment(
        { id, cardId: card.id, name: file.name, createdAt: this.clock.now() },
        file,
      );
      const current = need(this.repo.findCard(card.id));
      if (!current.coverId && file.mime.startsWith("image/"))
        this.repo.updateCard(card.id, { coverId: id });
      this.event(card.id, { type: "attachmentAdded", name: file.name });
    });
  }

  private event(cardId: string, event: CardEvent, clock = this.clock) {
    this.repo.appendEvent(clock.id(), cardId, event, clock.now());
  }

  private execute<K extends TasksCommandName>(
    op: K,
    input: unknown,
    clock: TasksClock = this.clock,
  ) {
    const handler = taskHandlers[op] as TaskHandlers[K];
    handler(parseTasksCommand(op, input), {
      repo: this.repo,
      clock,
      event: (cardId, e) => this.event(cardId, e, clock),
    });
  }
}
