import { X, Paperclip, CheckSquare, CalendarDays } from "lucide-react";
import { LabelPicker } from "./LabelsSection";
import type { CardEditor } from "../../presentation/useCardEditor";
import { useWorkspace } from "../../presentation/TasksContext";
import { useTranslator as useT } from "../../../../platform/localization/presentation/LanguageProvider";

export function CardQuickActions({ editor }: { editor: CardEditor }) {
 const translateText = useT();
 const { ask } = useWorkspace();
 const card = editor.card, board = editor.board, id = card.id;
 return (<div className="card-quick-actions">
              <button type="button" onClick={() => void editor.addFiles()}>
                <Paperclip size={15} />
                {translateText("Вложение")}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const name = await ask({
                    title: translateText("Новый чек-лист"),
                    label: translateText("Название"),
                    initial: translateText("Чек-лист"),
                  });
                  if (name) await editor.createChecklist(name);
                }}
              >
                <CheckSquare size={15} />
                {translateText("Чек-лист")}
              </button>
              <LabelPicker cardId={id} boardId={board.id} />
              <label
                className={"date-control " + (!card.due ? "date-empty" : "")}
              >
                <CalendarDays size={15} />
                {!card.due && (
                  <span className="date-placeholder">
                    {translateText("Срок задачи")}
                  </span>
                )}
                <input
                  type="date"
                  aria-label={translateText("Срок задачи")}
                  value={card.due || ""}
                  onChange={(e) => void editor.setDue(e.target.value || null)}
                />
              </label>
              {card.due && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={translateText("Убрать срок")}
                  onClick={() => void editor.setDue(null)}
                >
                  <X size={14} />
                </button>
              )}
            </div>);
}
