import { useTaskShortcuts } from "./board/useTaskShortcuts";
import { Popover } from "../../../app/presentation/Popover";
// Tasks main area: location bar, board toolbar and filters, the board itself,
// or the empty state when no active board exists.
import {
  Check,
  LayoutTemplate,
  LoaderCircle,
  MoreHorizontal,
  PanelsTopLeft,
  Plus,
  Search,
  Star,
  X,
} from "lucide-react";
import type { Board } from "../../../shared/types";
import { cardCount } from "../../../shared/i18n";
import { useTranslator as useT } from "../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../presentation/TasksContext";
import {
  boardTaskCount,
  type BoardFilter,
} from "../presentation/boardSelectors";
import { BoardCanvas } from "./Board";

export function TasksWorkspace({
  board,
  pending,
  filter,
  onFilter,
  onNewBoard,
  onTemplates,
  onArchive,
}: {
  board: Board | undefined;
  pending: number;
  filter: BoardFilter;
  onFilter: (patch: Partial<BoardFilter>) => void;
  onNewBoard: () => void;
  onTemplates: (listId: string) => void;
  onArchive: () => void;
}) {
  const translateText = useT();
  const { data, act, ask } = useWorkspace();
  useTaskShortcuts(() => onFilter({ search: "", status: "all", labelId: "" }));
  return (
    <>
      <header className="workspace-topbar">
        <div className="workspace-location">
          <PanelsTopLeft size={16} />
          {translateText("Доски")}
          {board && (
            <>
              <span>/</span>
              <span>{board.title}</span>
            </>
          )}
        </div>
        <div className="autosave-state" role="status">
          {pending ? (
            <>
              <LoaderCircle size={13} className="spinner" />
              {translateText("Сохранение\u2026")}
            </>
          ) : (
            <>
              <Check size={13} />
              {translateText("Сохранено на компьютере")}
            </>
          )}
        </div>
      </header>
      {board ? (
        <>
          <div className="board-toolbar">
            <div className="board-heading">
              <h1>{board.title}</h1>
              <button
                type="button"
                className={
                  "icon-button favorite " +
                  (board.favorite ? "is-favorite" : "")
                }
                aria-label={
                  board.favorite
                    ? translateText("Убрать доску из избранного")
                    : translateText("Добавить доску в избранное")
                }
                aria-pressed={board.favorite}
                onClick={() =>
                  void act("board.update", {
                    id: board.id,
                    favorite: !board.favorite,
                  })
                }
              >
                <Star size={18} />
              </button>
            </div>
            <div className="board-tools">
              <button
                type="button"
                className="quiet-button"
                onClick={() =>
                  onTemplates(
                    data.lists.find(
                      (l) => l.boardId === board.id && !l.archived,
                    )?.id || "",
                  )
                }
              >
                <LayoutTemplate size={15} />
                {translateText("Шаблоны")}
              </button>
              <Popover
                className="board-menu"
                ariaLabel={translateText("Меню доски")}
                label={<MoreHorizontal size={20} />}
              >
                <button
                  type="button"
                  onClick={async () => {
                    const title = await ask({
                      title: translateText("Название доски"),
                      label: translateText("Название"),
                      initial: board.title,
                    });
                    if (title)
                      await act("board.update", {
                        id: board.id,
                        title,
                      });
                  }}
                >
                  {translateText("Переименовать доску")}
                </button>
                <button type="button" onClick={onArchive}>
                  {translateText("Открыть архив")}
                </button>
                <hr />
                <button
                  type="button"
                  onClick={async () => {
                    if (
                      await ask({
                        title: translateText("Архивировать доску?"),
                        description: translateText(
                          "Колонки, задачи и вложения сохранятся. Доску можно восстановить из архива.",
                        ),
                        confirm: true,
                        submit: translateText("В архив"),
                      })
                    )
                      await act("board.update", {
                        id: board.id,
                        archived: true,
                      });
                  }}
                >
                  {translateText("Архивировать доску")}
                </button>
              </Popover>
            </div>
          </div>
          <div className="board-filterbar">
            <label className="search-input">
              <Search size={15} />
              <input
                aria-label={translateText("Поиск карточек")}
                placeholder={translateText("Найти на доске\u2026")}
                value={filter.search}
                onChange={(e) => onFilter({ search: e.target.value })}
              />
              {filter.search && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={translateText("Очистить поиск")}
                  onClick={() => onFilter({ search: "" })}
                >
                  <X size={13} />
                </button>
              )}
            </label>
            <select
              aria-label={translateText("Фильтр выполнения")}
              value={filter.status}
              onChange={(e) => onFilter({ status: e.target.value })}
            >
              <option value="all">{translateText("Все задачи")}</option>
              <option value="open">{translateText("Невыполненные")}</option>
              <option value="done">{translateText("Выполненные")}</option>
            </select>
            {data.labels.some((l) => l.boardId === board.id) && (
              <select
                aria-label={translateText("Фильтр по метке")}
                value={filter.labelId}
                onChange={(e) => onFilter({ labelId: e.target.value })}
              >
                <option value="">{translateText("Все метки")}</option>
                {data.labels
                  .filter((l) => l.boardId === board.id)
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
              </select>
            )}
            {(filter.search || filter.status !== "all" || filter.labelId) && (
              <button
                type="button"
                className="text-button"
                onClick={() =>
                  onFilter({ search: "", status: "all", labelId: "" })
                }
              >
                {translateText("Сбросить фильтры")}
              </button>
            )}
            <span className="board-task-count">
              {cardCount(
                data.settings.language,
                boardTaskCount(data, board.id),
              )}
            </span>
          </div>
          <BoardCanvas
            key={board.id}
            boardId={board.id}
            search={filter.search}
            status={filter.status}
            labelId={filter.labelId}
            onTemplates={onTemplates}
          />
        </>
      ) : (
        <main className="empty-workspace">
          <div className="empty-mark">
            <PanelsTopLeft size={32} strokeWidth={1.3} />
          </div>
          <span className="eyebrow">
            {translateText("ВАШЕ ЛИЧНОЕ ПРОСТРАНСТВО")}
          </span>
          <h1>{translateText("С чего начнём?")}</h1>
          <p>
            {translateText(
              "Создайте доску для проекта, планов или повседневных дел.",
            )}
          </p>
          <button type="button" className="primary" onClick={onNewBoard}>
            <Plus size={17} />
            {translateText("Создать первую доску")}
          </button>
        </main>
      )}
    </>
  );
}
