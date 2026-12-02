import { Popover } from "../../../../app/presentation/Popover";
import { useRef, useState } from "react";
import { Check, Tag, X } from "lucide-react";
import { LABEL_COLORS } from "../../../../shared/types";
import { cardLabels } from "../../presentation/cardSelectors";
import { useTranslator as useT } from "../../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../../presentation/TasksContext";
/** Popover to assign, create and delete the board's labels. */
export function LabelPicker({
  cardId: id,
  boardId,
}: {
  cardId: string;
  boardId: string;
}) {
  const translateText = useT();
  const { data, act, ask } = useWorkspace();
  const board = { id: boardId };
  const [query, setQuery] = useState("");
  return (
    <Popover
      panelClassName="label-panel"
      label={
        <>
          <Tag size={15} />
          {translateText("Метки")}
        </>
      }
    >
      <h4>{translateText("Метки доски")}</h4>
      <input
        aria-label={translateText("Найти метку")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {data.labels
        .filter(
          (l) =>
            l.boardId === board.id &&
            l.title.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
        )
        .map((l) => {
          const enabled = data.cardLabels.some(
            (cl) => cl.cardId === id && cl.labelId === l.id,
          );
          return (
            <div className="label-choice" key={l.id}>
              <button
                type="button"
                className={"label-fill label-" + l.color}
                onClick={() =>
                  void act("card.label", {
                    cardId: id,
                    labelId: l.id,
                    enabled: !enabled,
                  })
                }
                aria-pressed={enabled}
              >
                {l.title}
                {enabled && <Check size={14} />}
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={translateText("Удалить метку ") + l.title}
                onClick={async () => {
                  if (
                    await ask({
                      title: translateText("Удалить метку?"),
                      confirm: true,
                      danger: true,
                      description: translateText(
                        "Она будет убрана со всех карточек этой доски.",
                      ),
                    })
                  )
                    await act("label.delete", { id: l.id });
                }}
              >
                <X size={13} />
              </button>
            </div>
          );
        })}
      <NewLabel boardId={board.id} />
    </Popover>
  );
}
/** Read-only chips of the card's labels. */
export function CardLabelChips({ cardId }: { cardId: string }) {
  const { data } = useWorkspace();
  const labels = cardLabels(data, cardId);
  if (!labels.length) return null;
  return (
    <div className="card-labels">
      {labels.map((l) => (
        <span className={"label-fill label-" + l.color} key={l.id}>
          {l.title}
        </span>
      ))}
    </div>
  );
}
function NewLabel({ boardId }: { boardId: string }) {
  const translateText = useT();
  const { act } = useWorkspace();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [name, setName] = useState(""),
    [color, setColor] = useState<(typeof LABEL_COLORS)[number]>("sage");
  return (
    <form
      className="new-label"
      onSubmit={async (e) => {
        e.preventDefault();
        if (name.trim() && !busy.current) {
          busy.current = true;
          setPending(true);
          const result = await act("label.create", {
            boardId,
            title: name,
            color,
          });
          busy.current = false;
          setPending(false);
          if (result) setName("");
        }
      }}
    >
      <input
        aria-label={translateText("Название метки")}
        placeholder={translateText("Новая метка")}
        value={name}
        readOnly={pending}
        maxLength={200}
        onChange={(e) => setName(e.target.value)}
      />
      <div className="color-choices">
        {LABEL_COLORS.map((c) => (
          <button
            type="button"
            className={"label-" + c + " " + (color === c ? "selected" : "")}
            aria-label={translateText("Цвет ") + c}
            aria-pressed={color === c}
            key={c}
            onClick={() => setColor(c)}
          >
            {color === c && <Check size={13} />}
          </button>
        ))}
      </div>
      <button type="submit" disabled={pending || !name.trim()}>
        {translateText("Создать метку")}
      </button>
    </form>
  );
}
