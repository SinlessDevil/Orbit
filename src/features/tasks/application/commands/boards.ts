// Board, list, label and settings commands, and bulk removal.
import { translate } from "../../../../shared/i18n";
import { placeAt } from "../../domain/ordering";
import { need, type TaskHandlers } from "./context";

/** Lists every new board starts with (translated into the UI language). */
const STARTER_LISTS = ["Нужно сделать", "В процессе", "Готово"];

export const boardCommands: Pick<
  TaskHandlers,
  | "board.create"
  | "board.update"
  | "list.create"
  | "list.update"
  | "list.move"
  | "label.create"
  | "label.delete"
  | "settings.update"
  | "archive.purge"
  | "data.clear"
> = {
  "board.create": (p, { repo, clock }) => {
    const board = clock.id();
    repo.insertBoard({
      id: board,
      title: p.title,
      favorite: false,
      archived: false,
      createdAt: clock.now(),
    });
    const language = repo.language();
    STARTER_LISTS.forEach((name, position) =>
      repo.insertList({
        id: clock.id(),
        boardId: board,
        title: translate(language, name),
        position,
        archived: false,
      }),
    );
    repo.updateSettings({ lastBoardId: board });
  },
  "board.update": ({ id, ...patch }, { repo }) => {
    need(repo.findBoard(id));
    repo.updateBoard(id, patch);
  },
  "list.create": (p, { repo, clock }) => {
    need(repo.findBoard(p.boardId));
    repo.insertList({
      id: clock.id(),
      boardId: p.boardId,
      title: p.title,
      position: repo.countLists(p.boardId),
      archived: false,
    });
  },
  "list.update": ({ id, ...patch }, { repo }) => {
    need(repo.findList(id));
    repo.updateList(id, patch);
  },
  "list.move": (p, { repo }) => {
    const list = need(repo.findList(p.id));
    repo.setListOrder(
      placeAt(repo.activeListIds(list.boardId, p.id), p.id, p.index),
    );
  },
  "label.create": (p, { repo, clock }) => {
    need(repo.findBoard(p.boardId));
    repo.insertLabel({
      id: clock.id(),
      boardId: p.boardId,
      title: p.title,
      color: p.color,
    });
  },
  "label.delete": (p, { repo }) => {
    need(repo.findLabel(p.id));
    repo.deleteLabel(p.id);
  },
  "archive.purge": (_p, { repo }) => repo.deleteArchived(),
  "data.clear": (_p, { repo }) => repo.deleteAllBoards(),
  "settings.update": (p, { repo }) => {
    if (p.lastBoardId) need(repo.findBoard(p.lastBoardId));
    repo.updateSettings(p);
  },
};
