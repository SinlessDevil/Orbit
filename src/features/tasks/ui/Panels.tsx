import { documentText } from "../../../platform/text/document";
import { useTranslator as useT } from "../../../platform/localization/presentation/LanguageProvider";
import { useRef, useState } from "react";
import { Trash2, LayoutTemplate, Archive, RotateCcw } from "lucide-react";
import { useWorkspace } from "../presentation/TasksContext";
import { Panel } from "../../../app/presentation/Panel";
export function TemplatesPanel({
  boardId,
  listId,
  onClose,
}: {
  boardId: string;
  listId: string;
  onClose: () => void;
}) {
  const translateText = useT();
  const { data, act, openCard, notify } = useWorkspace();
  const lists = data.lists.filter((l) => l.boardId === boardId && !l.archived),
    [target, setTarget] = useState(listId || lists[0]?.id || "");
  const [selected, setSelected] = useState<string | null>(null),
    [draftName, setDraftName] = useState("");
  const busy = useRef(false);
  const [creating, setCreating] = useState(false);
  const template = data.cards.find((c) => c.id === selected);
  const templates = data.cards.filter(
    (c) => c.isTemplate && !c.archived && lists.some((l) => l.id === c.listId),
  );
  return (
    <Panel title={translateText("Шаблоны карточек")} onClose={onClose}>
      <p className="muted">
        {translateText(
          "Создайте шаблон из любой открытой карточки. Новые задачи получат её описание, вложения и чек-листы со снятыми галочками.",
        )}
      </p>
      {templates.length > 0 ? (
        <>
          <label className="field">
            {translateText("Создавать в колонке")}
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          </label>
          {template && (
            <section className="template-preview">
              <h3>{translateText("Предпросмотр шаблона")}</h3>
              <p>
                {documentText(template.description).slice(0, 600) ||
                  translateText("Без описания")}
              </p>
              <label className="field">
                {translateText("Название задачи")}
                <input
                  value={draftName}
                  maxLength={200}
                  onChange={(e) => setDraftName(e.target.value)}
                />
              </label>
              <button
                className="primary"
                disabled={creating || !draftName.trim() || !target}
                onClick={async () => {
                  if (busy.current) return;
                  busy.current = true;
                  setCreating(true);
                  const before = new Set(data.cards.map((c) => c.id));
                  const result = await act("card.copy", {
                    id: template.id,
                    listId: target,
                    asTemplate: false,
                    title: draftName,
                  });
                  busy.current = false;
                  setCreating(false);
                  if (!result) return;
                  const fresh = result.cards.find((c) => !before.has(c.id));
                  onClose();
                  if (fresh) openCard(fresh.id);
                }}
              >
                {translateText("Создать карточку")}
              </button>
            </section>
          )}
          <div className="entity-list">
            {templates.map((t) => (
              <div className="entity-row" key={t.id}>
                <LayoutTemplate size={18} />
                <button
                  className="entity-title"
                  type="button"
                  onClick={() => {
                    onClose();
                    openCard(t.id);
                  }}
                >
                  {t.title}
                </button>
                <button
                  type="button"
                  disabled={!target}
                  onClick={() => {
                    setSelected(t.id);
                    setDraftName(t.title);
                  }}
                >
                  {translateText("Использовать")}
                </button>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="panel-empty">
          <LayoutTemplate size={32} />
          <h3>{translateText("Здесь будут ваши заготовки")}</h3>
          <p>
            {translateText("В карточке нажмите \u00ABСохранить шаблон\u00BB.")}
          </p>
        </div>
      )}
    </Panel>
  );
}
export function ArchivePanel({
  boardId,
  onClose,
  onBoardRestored,
}: {
  boardId: string | null;
  onClose: () => void;
  onBoardRestored: (id: string) => void;
}) {
  const translateText = useT();
  const { data, act, ask, openCard } = useWorkspace();
  const [tab, setTab] = useState("cards");
  const [query, setQuery] = useState("");
  const match = (title: string) =>
    title.toLocaleLowerCase().includes(query.toLocaleLowerCase());
  const lists = data.lists.filter((l) => !boardId || l.boardId === boardId),
    cards = data.cards.filter(
      (c) =>
        c.archived && match(c.title) && lists.some((l) => l.id === c.listId),
    );
  return (
    <Panel title={translateText("Архив")} onClose={onClose}>
      <input
        className="archive-search"
        aria-label={translateText("Поиск в архиве")}
        placeholder={translateText("Поиск в архиве")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="segmented">
        {[
          ["cards", translateText("Карточки")],
          ["lists", translateText("Колонки")],
          ["boards", translateText("Доски")],
        ].map(([id, label]) => (
          <button
            type="button"
            aria-pressed={tab === id}
            key={id}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="entity-list">
        {tab === "cards" &&
          cards.map((c) => (
            <div className="entity-row" key={c.id}>
              <Archive size={16} />
              <button
                type="button"
                className="entity-title"
                onClick={() => {
                  onClose();
                  openCard(c.id);
                }}
              >
                {c.title}
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={translateText("Восстановить ") + c.title}
                onClick={() =>
                  void act("card.update", { id: c.id, archived: false })
                }
              >
                <RotateCcw size={16} />
              </button>
              <button
                type="button"
                className="icon-button danger-text"
                aria-label={translateText("Удалить навсегда ") + c.title}
                onClick={async () => {
                  if (
                    await ask({
                      title: translateText("Удалить карточку навсегда?"),
                      description: translateText(
                        "Будут удалены текст, чек-листы и записи этой карточки. Это действие нельзя отменить.",
                      ),
                      confirm: true,
                      danger: true,
                      submit: translateText("Удалить навсегда"),
                    })
                  )
                    await act("card.delete", { id: c.id });
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        {tab === "lists" &&
          lists
            .filter((l) => l.archived && match(l.title))
            .map((l) => (
              <div className="entity-row" key={l.id}>
                <Archive size={16} />
                <span className="entity-title">{l.title}</span>
                <button
                  type="button"
                  onClick={() =>
                    void act("list.update", { id: l.id, archived: false })
                  }
                >
                  <RotateCcw size={14} />
                  {translateText("Восстановить")}
                </button>
              </div>
            ))}
        {tab === "boards" &&
          data.boards
            .filter((b) => b.archived && match(b.title))
            .map((b) => (
              <div className="entity-row" key={b.id}>
                <Archive size={16} />
                <span className="entity-title">{b.title}</span>
                <button
                  type="button"
                  onClick={async () => {
                    const result = await act("board.update", {
                      id: b.id,
                      archived: false,
                    });
                    if (result) onBoardRestored(b.id);
                  }}
                >
                  <RotateCcw size={14} />
                  {translateText("Восстановить")}
                </button>
              </div>
            ))}
      </div>
      {((tab === "cards" && !cards.length) ||
        (tab === "lists" && !lists.some((l) => l.archived && match(l.title))) ||
        (tab === "boards" &&
          !data.boards.some((b) => b.archived && match(b.title)))) && (
        <div className="panel-empty">
          <Archive size={30} />
          <h3>
            {query
              ? translateText("Ничего не найдено")
              : translateText("Архив пуст")}
          </h3>
          <p>
            {translateText("Здесь можно восстановить сохранённые объекты.")}
          </p>
        </div>
      )}
    </Panel>
  );
}
