// Tasks section of the app sidebar: favorite and all active boards. A
// double click renames a board; the right-click menu renames it or marks it
// favorite (useBoardActions).
import { Plus, Star } from "lucide-react";
import { useTranslator as useT } from "../../../platform/localization/presentation/LanguageProvider";
import { useContextMenu } from "../../../app/presentation/ContextMenu";
import { useWorkspace } from "../presentation/TasksContext";
import { useBoardActions } from "../presentation/useBoardActions";
import type { Board } from "../model";

export function BoardNavigation({
  selectedId,
  onSelect,
  onNewBoard,
}: {
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  onNewBoard: () => void;
}) {
  const translateText = useT();
  const { data } = useWorkspace();
  const actions = useBoardActions(),
    menu = useContextMenu();
  const item = (b: Board, star: boolean) => (
    <button
      key={b.id}
      type="button"
      className={"board-nav-item " + (b.id === selectedId ? "selected" : "")}
      onClick={() => onSelect(b.id)}
      onDoubleClick={() => void actions.rename(b)}
      onContextMenu={(e) => menu.open(e, b.title, actions.menu(b))}
    >
      <span className="board-marker" />
      <span>{b.title}</span>
      {star && b.favorite && <Star size={12} className="nav-star" />}
    </button>
  );
  return (
    <>
      <div className="sidebar-section-label">
        <span>{translateText("РАБОЧИЕ ДОСКИ")}</span>
        <button
          type="button"
          className="icon-button"
          aria-label={translateText("Создать доску")}
          onClick={onNewBoard}
        >
          <Plus size={17} />
        </button>
      </div>
      <nav aria-label={translateText("Доски")} className="board-navigation">
        {data.boards.some((b) => b.favorite && !b.archived) && (
          <div className="nav-section">
            <span className="nav-section-title">
              <Star size={12} />
              {translateText("Избранное")}
            </span>
            {data.boards
              .filter((b) => b.favorite && !b.archived)
              .map((b) => item(b, false))}
          </div>
        )}
        <div className="nav-section">
          {data.boards.some((b) => b.favorite && !b.archived) && (
            <span className="nav-section-title">
              {translateText("Все доски")}
            </span>
          )}
          {data.boards.filter((b) => !b.archived).map((b) => item(b, true))}
        </div>
      </nav>
      {menu.element}
      <button type="button" className="sidebar-add" onClick={onNewBoard}>
        <Plus size={16} />
        {translateText("Новая доска")}
      </button>
    </>
  );
}
