// Board actions shared by the board header and the sidebar list: rename
// (asks for the new name) and favorite, through the Tasks commands, and the
// right-click menu of a board built from them.
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import type { ContextMenuItem } from "../../../app/presentation/ContextMenu";
import type { Board } from "../model";
import { useWorkspace } from "./TasksContext";

export function useBoardActions() {
  const { act, ask } = useWorkspace();
  const t = useTranslator();
  const rename = async (board: Board) => {
    const title = await ask({
      title: t("Название доски"),
      label: t("Название"),
      initial: board.title,
    });
    if (title && title !== board.title)
      await act("board.update", { id: board.id, title });
  };
  const toggleFavorite = (board: Board) =>
    act("board.update", { id: board.id, favorite: !board.favorite });
  return {
    rename,
    toggleFavorite,
    menu: (board: Board): ContextMenuItem[] => [
      { label: t("Переименовать доску"), onSelect: () => void rename(board) },
      {
        label: board.favorite
          ? t("Убрать доску из избранного")
          : t("Добавить доску в избранное"),
        onSelect: () => void toggleFavorite(board),
      },
    ],
  };
}
