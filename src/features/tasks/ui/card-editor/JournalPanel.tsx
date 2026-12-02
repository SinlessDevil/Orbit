import { useRef, useState } from "react";
import { Clock, CornerDownLeft, MessageSquare } from "lucide-react";
import { localeFor } from "../../../../shared/i18n";
import { activityText } from "../../presentation/activityText";
import { cardJournal } from "../../presentation/cardSelectors";
import { useTranslator as useT } from "../../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../../presentation/TasksContext";
/** Personal notes form and the card's notes/events timeline. */
export function JournalPanel({ cardId: id }: { cardId: string }) {
  const translateText = useT();
  const { data, act } = useWorkspace();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [showEvents, setShowEvents] = useState(true);
  const [comment, setComment] = useState("");
  return (
    <aside className="card-journal">
      <h3>
        <MessageSquare size={17} />
        {translateText("Записи и события")}
      </h3>
      <button
        type="button"
        className="text-button"
        aria-pressed={showEvents}
        onClick={() => setShowEvents(!showEvents)}
      >
        {showEvents
          ? translateText("Скрыть события")
          : translateText("Показать события")}
      </button>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (comment.trim() && !busy.current) {
            busy.current = true;
            setPending(true);
            const result = await act("comment.add", {
              cardId: id,
              text: comment,
            });
            busy.current = false;
            setPending(false);
            if (result) setComment("");
          }
        }}
      >
        <textarea
          aria-label={translateText("Личная запись к задаче")}
          placeholder={translateText("Добавить запись\u2026")}
          value={comment}
          readOnly={pending}
          onChange={(e) => setComment(e.target.value)}
          rows={3}
        />
        <button type="submit" disabled={pending || !comment.trim()}>
          <CornerDownLeft size={14} />
          {translateText("Добавить")}
        </button>
      </form>
      <div className="journal-entries">
        {cardJournal(data, id)
          .filter((entry) => showEvents || entry.kind === "comment")
          .map((entry) => (
            <div key={entry.id} className={"journal-entry " + entry.kind}>
              <div className="entry-symbol">
                {entry.kind === "comment" ? (
                  <MessageSquare size={13} />
                ) : (
                  <Clock size={13} />
                )}
              </div>
              <div>
                <p>
                  {entry.kind === "event"
                    ? activityText(data.settings.language, entry.message)
                    : entry.message}
                </p>
                <time>
                  {new Date(entry.createdAt).toLocaleString(
                    localeFor(data.settings.language),
                    {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    },
                  )}
                </time>
                {entry.kind === "comment" && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => void act("comment.delete", { id: entry.id })}
                  >
                    {translateText("Удалить")}
                  </button>
                )}
              </div>
            </div>
          ))}
      </div>
    </aside>
  );
}
