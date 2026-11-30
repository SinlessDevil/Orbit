// Tasks section of the app sidebar: favorite and all active boards.
import { Plus, Star } from "lucide-react";
import { useTranslator as useT } from "../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../presentation/TasksContext";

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
              .map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={
                    "board-nav-item " + (b.id === selectedId ? "selected" : "")
                  }
                  onClick={() => onSelect(b.id)}
                >
                  <span className="board-marker" />
                  {b.title}
                </button>
              ))}
          </div>
        )}
        <div className="nav-section">
          {data.boards.some((b) => b.favorite && !b.archived) && (
            <span className="nav-section-title">
              {translateText("Все доски")}
            </span>
          )}
          {data.boards
            .filter((b) => !b.archived)
            .map((b) => (
              <button
                key={b.id}
                type="button"
                className={
                  "board-nav-item " + (b.id === selectedId ? "selected" : "")
                }
                onClick={() => onSelect(b.id)}
              >
                <span className="board-marker" />
                <span>{b.title}</span>
                {b.favorite && <Star size={12} className="nav-star" />}
              </button>
            ))}
        </div>
      </nav>
      <button type="button" className="sidebar-add" onClick={onNewBoard}>
        <Plus size={16} />
        {translateText("Новая доска")}
      </button>
    </>
  );
}
