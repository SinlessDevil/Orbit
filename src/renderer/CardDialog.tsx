import { useT } from "./i18n";
import { localeFor, translateActivity } from "../shared/i18n";
import { useEffect, useState } from "react";
import {
  X,
  Check,
  CheckSquare,
  AlignLeft,
  Paperclip,
  Tag,
  CalendarDays,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Archive,
  Copy,
  LayoutTemplate,
  Image,
  ExternalLink,
  MessageSquare,
  Clock,
  CornerDownLeft,
} from "lucide-react";
import type { Card, Checklist, Attachment } from "../shared/types";
import { LABEL_COLORS } from "../shared/types";
import { useWorkspace, bytes, media } from "./context";
import { DescriptionEditor } from "./Editor";
export function CardDialog({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const translateText = useT();
  const { data, act, ask, files, notify, openCard } = useWorkspace();
  const card = data.cards.find((c) => c.id === id)!;
  const [title, setTitle] = useState(card.title),
    [comment, setComment] = useState(""),
    [viewer, setViewer] = useState<Attachment | null>(null),
    [hideDone, setHideDone] = useState<Record<string, boolean>>({});
  const list = data.lists.find((l) => l.id === card.listId)!;
  const board = data.boards.find((b) => b.id === list.boardId)!;
  const attachments = data.attachments.filter((a) => a.cardId === id);
  const checks = data.checklists.filter((c) => c.cardId === id);
  const commitTitle = () => {
    if (title.trim() && title.trim() !== card.title)
      void act("card.update", { id, title: title.trim() });
    else if (!title.trim()) setTitle(card.title);
  };
  const close = () => {
    commitTitle();
    onClose();
  };
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".prompt-layer")) {
        if (viewer) setViewer(null);
        else close();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [title, viewer]);
  const addFiles = () => files(() => window.workspace.addFiles(id));
  const paste = async () => {
    const result = await files(() => window.workspace.pasteImage(id));
    if (!result) notify(translateText("В буфере обмена нет изображения."));
  };
  const copy = async (asTemplate: boolean) => {
    const before = new Set(data.cards.map((c) => c.id));
    const result = await act("card.copy", {
      id,
      listId: card.listId,
      asTemplate,
    });
    if (result) {
      notify(
        asTemplate
          ? translateText("Шаблон сохранён")
          : translateText("Карточка скопирована"),
      );
      if (!asTemplate) {
        const fresh = result.cards.find((c) => !before.has(c.id));
        if (fresh) openCard(fresh.id);
      }
    }
  };
  return (
    <div
      className="modal-backdrop card-layer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        className="card-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={translateText("Карточка задачи")}
        onPaste={(e) => {
          if (
            [...e.clipboardData.items].some((i) => i.type.startsWith("image/"))
          ) {
            e.preventDefault();
            void paste();
          }
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          }
        }}
        onDrop={(e) => {
          if (e.dataTransfer.files.length) {
            e.preventDefault();
            void files(() =>
              window.workspace.dropFiles(id, Array.from(e.dataTransfer.files)),
            );
          }
        }}
      >
        <header className="card-dialog-header">
          <div className="card-breadcrumb">
            <span>{board.title}</span>
            <span>/</span>
            <select
              aria-label={translateText("Колонка карточки")}
              value={card.listId}
              onChange={(e) =>
                void act("card.move", {
                  id,
                  listId: e.target.value,
                  index: 999999,
                })
              }
            >
              {data.lists
                .filter((l) => l.boardId === board.id && !l.archived)
                .map((l) => (
                  <option value={l.id} key={l.id}>
                    {l.title}
                  </option>
                ))}
            </select>
            {card.isTemplate && (
              <span className="chip">
                <LayoutTemplate size={13} />
                {translateText("Шаблон")}
              </span>
            )}
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={close}
            aria-label={translateText("Закрыть карточку")}
          >
            <X size={20} />
          </button>
        </header>
        <div className="card-dialog-columns">
          <main className="card-main">
            <div className="card-title-row">
              <button
                type="button"
                className={"completion large " + (card.done ? "checked" : "")}
                aria-label={
                  card.done
                    ? translateText("Отметить невыполненной")
                    : translateText("Отметить выполненной")
                }
                aria-pressed={card.done}
                onClick={() =>
                  void act("card.update", { id, done: !card.done })
                }
              >
                {card.done && <Check size={16} />}
              </button>
              <textarea
                aria-label={translateText("Название задачи")}
                className="card-title-input"
                value={title}
                maxLength={200}
                rows={2}
                onChange={(e) => {
                  const value = e.target.value;
                  setTitle(value);
                  if (value.trim())
                    void act("card.update", { id, title: value.trim() });
                }}
                onBlur={commitTitle}
              />
            </div>
            <div className="card-quick-actions">
              <button type="button" onClick={() => void addFiles()}>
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
                  if (name)
                    await act("checklist.create", { cardId: id, title: name });
                }}
              >
                <CheckSquare size={15} />
                {translateText("Чек-лист")}
              </button>
              <details className="popover">
                <summary>
                  <Tag size={15} />
                  {translateText("Метки")}
                </summary>
                <div className="popover-panel label-panel">
                  <h4>{translateText("Метки доски")}</h4>
                  {data.labels
                    .filter((l) => l.boardId === board.id)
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
                            aria-label={
                              translateText("Удалить метку ") + l.title
                            }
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
                </div>
              </details>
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
                  onChange={(e) =>
                    void act("card.update", { id, due: e.target.value || null })
                  }
                />
              </label>
              {card.due && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={translateText("Убрать срок")}
                  onClick={() => void act("card.update", { id, due: null })}
                >
                  <X size={14} />
                </button>
              )}
            </div>
            {data.cardLabels.some((l) => l.cardId === id) && (
              <div className="card-labels">
                {data.cardLabels
                  .filter((l) => l.cardId === id)
                  .map((cl) => {
                    const l = data.labels.find((l) => l.id === cl.labelId);
                    return (
                      l && (
                        <span
                          className={"label-fill label-" + l.color}
                          key={l.id}
                        >
                          {l.title}
                        </span>
                      )
                    );
                  })}
              </div>
            )}
            <section className="card-section">
              <h3>
                <AlignLeft size={18} />
                {translateText("Описание")}
                <span className="section-note">
                  {translateText("Сохраняется автоматически")}
                </span>
              </h3>
              <DescriptionEditor
                key={id}
                cardId={id}
                content={card.description}
              />
            </section>
            {checks.map((check) => (
              <ChecklistSection
                key={check.id}
                checklist={check}
                hiddenDone={hideDone[check.id] || false}
                toggleHidden={() =>
                  setHideDone({ ...hideDone, [check.id]: !hideDone[check.id] })
                }
              />
            ))}
            <section className="card-section">
              <h3>
                <Paperclip size={18} />
                {translateText("Вложения")}
                <span className="section-note">{attachments.length || ""}</span>
              </h3>
              {attachments.length > 0 ? (
                <div className="attachments-grid">
                  {attachments.map((a) => (
                    <div className="attachment" key={a.id}>
                      <button
                        type="button"
                        className="attachment-preview"
                        aria-label={translateText("Посмотреть ") + a.name}
                        onClick={() =>
                          a.mime.startsWith("image/")
                            ? setViewer(a)
                            : void window.workspace
                                .openAttachment(a.id)
                                .catch((e) => notify(String(e)))
                        }
                      >
                        {a.hasPreview ? (
                          <img
                            src={media(a.blobHash)}
                            loading="lazy"
                            alt={a.name}
                          />
                        ) : a.mime.startsWith("image/") ? (
                          <Image size={28} />
                        ) : (
                          <Paperclip size={26} />
                        )}
                      </button>
                      <div className="attachment-info">
                        <span title={a.name}>{a.name}</span>
                        <small>
                          {bytes(a.size, data.settings.language)}
                          {card.coverId === a.id
                            ? translateText(" \u00B7 Обложка")
                            : ""}
                        </small>
                        <div className="attachment-actions">
                          {a.mime.startsWith("image/") && (
                            <button
                              type="button"
                              className="text-button"
                              onClick={() =>
                                void act("attachment.cover", {
                                  cardId: id,
                                  attachmentId:
                                    card.coverId === a.id ? null : a.id,
                                })
                              }
                            >
                              {card.coverId === a.id
                                ? translateText("Убрать обложку")
                                : translateText("На обложку")}
                            </button>
                          )}
                          <button
                            type="button"
                            className="text-button danger-text"
                            onClick={async () => {
                              if (
                                await ask({
                                  title: translateText("Убрать вложение?"),
                                  confirm: true,
                                  description: a.name,
                                  submit: translateText("Убрать"),
                                })
                              )
                                await act("attachment.remove", { id: a.id });
                            }}
                          >
                            {translateText("Убрать")}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="attachment-empty">
                  {translateText(
                    "Перетащите сюда файлы или вставьте картинку через Ctrl+V.",
                  )}
                </div>
              )}
              <div className="section-buttons">
                <button
                  type="button"
                  className="quiet-button"
                  onClick={() => void addFiles()}
                >
                  <Plus size={14} />
                  {translateText("Добавить файл")}
                </button>
                <button
                  type="button"
                  className="quiet-button"
                  onClick={() => void paste()}
                >
                  {translateText("Вставить картинку")}
                </button>
              </div>
            </section>
            <footer className="card-footer">
              <button type="button" onClick={() => void copy(false)}>
                <Copy size={15} />
                {translateText("Копировать")}
              </button>
              <button type="button" onClick={() => void copy(true)}>
                <LayoutTemplate size={15} />
                {translateText("Сохранить шаблон")}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await act("card.update", { id, archived: !card.archived });
                  close();
                }}
              >
                <Archive size={15} />
                {card.archived
                  ? translateText("Восстановить")
                  : translateText("В архив")}
              </button>
            </footer>
          </main>
          <aside className="card-journal">
            <h3>
              <MessageSquare size={17} />
              {translateText("Записи и события")}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (comment.trim()) {
                  await act("comment.add", { cardId: id, text: comment });
                  setComment("");
                }
              }}
            >
              <textarea
                aria-label={translateText("Личная запись к задаче")}
                placeholder={translateText("Добавить запись\u2026")}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
              />
              <button type="submit" disabled={!comment.trim()}>
                <CornerDownLeft size={14} />
                {translateText("Добавить")}
              </button>
            </form>
            <div className="journal-entries">
              {[
                ...data.comments
                  .filter((c) => c.cardId === id)
                  .map((c) => ({
                    ...c,
                    kind: "comment" as const,
                    message: c.text,
                  })),
                ...data.activity
                  .filter((a) => a.cardId === id)
                  .map((a) => ({ ...a, kind: "event" as const })),
              ]
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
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
                          ? translateActivity(
                              data.settings.language,
                              entry.message,
                            )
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
                          onClick={() =>
                            void act("comment.delete", { id: entry.id })
                          }
                        >
                          {translateText("Удалить")}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </aside>
        </div>
      </section>
      {viewer && (
        <div
          className="lightbox"
          role="dialog"
          aria-label={translateText("Просмотр изображения")}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setViewer(null);
          }}
        >
          <header>
            <span>{viewer.name}</span>
            <button
              type="button"
              onClick={() =>
                void window.workspace
                  .openAttachment(viewer.id)
                  .catch((e) => notify(String(e)))
              }
            >
              <ExternalLink size={15} />
              {translateText("Открыть в Windows")}
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={translateText("Закрыть изображение")}
              onClick={() => setViewer(null)}
            >
              <X size={20} />
            </button>
          </header>
          <img src={media(viewer.blobHash, false)} alt={viewer.name} />
        </div>
      )}
    </div>
  );
}
function NewLabel({ boardId }: { boardId: string }) {
  const translateText = useT();
  const { act } = useWorkspace();
  const [name, setName] = useState(""),
    [color, setColor] = useState<(typeof LABEL_COLORS)[number]>("sage");
  return (
    <form
      className="new-label"
      onSubmit={async (e) => {
        e.preventDefault();
        if (name.trim()) {
          await act("label.create", { boardId, title: name, color });
          setName("");
        }
      }}
    >
      <input
        aria-label={translateText("Название метки")}
        placeholder={translateText("Новая метка")}
        value={name}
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
      <button type="submit" disabled={!name.trim()}>
        {translateText("Создать метку")}
      </button>
    </form>
  );
}
function ChecklistSection({
  checklist,
  hiddenDone,
  toggleHidden,
}: {
  checklist: Checklist;
  hiddenDone: boolean;
  toggleHidden: () => void;
}) {
  const translateText = useT();
  const { data, act, ask } = useWorkspace();
  const [draft, setDraft] = useState("");
  const items = data.items.filter((i) => i.checklistId === checklist.id),
    done = items.filter((i) => i.done).length,
    percent = items.length ? Math.round((done / items.length) * 100) : 0;
  return (
    <section className="card-section checklist">
      <div className="checklist-heading">
        <h3>
          <CheckSquare size={18} />
          <button
            type="button"
            className="heading-button"
            onClick={async () => {
              const title = await ask({
                title: translateText("Название чек-листа"),
                label: translateText("Название"),
                initial: checklist.title,
              });
              if (title)
                await act("checklist.update", { id: checklist.id, title });
            }}
          >
            {checklist.title}
          </button>
        </h3>
        <div>
          <button type="button" className="text-button" onClick={toggleHidden}>
            {hiddenDone
              ? translateText("Показать выполненные")
              : translateText("Скрыть выполненные")}
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={translateText("Удалить чек-лист ") + checklist.title}
            onClick={async () => {
              if (
                await ask({
                  title: translateText("Удалить чек-лист?"),
                  confirm: true,
                  danger: true,
                  description: checklist.title,
                })
              )
                await act("checklist.delete", { id: checklist.id });
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      <div className="checklist-progress">
        <span>{percent}%</span>
        <div
          role="progressbar"
          aria-label={translateText("Прогресс ") + checklist.title}
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i style={{ width: percent + "%" }} />
        </div>
      </div>
      <div className="checklist-items">
        {items.map((item, index) =>
          hiddenDone && item.done ? null : (
            <div
              className={"check-item " + (item.done ? "done" : "")}
              key={item.id}
            >
              <label>
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() =>
                    void act("item.update", { id: item.id, done: !item.done })
                  }
                />
                <span
                  onDoubleClick={async () => {
                    const title = await ask({
                      title: translateText("Изменить пункт"),
                      label: translateText("Текст"),
                      initial: item.title,
                    });
                    if (title) await act("item.update", { id: item.id, title });
                  }}
                >
                  {item.title}
                </span>
              </label>
              <div className="item-actions">
                <button
                  type="button"
                  className="icon-button"
                  disabled={!index}
                  aria-label={translateText("Поднять ") + item.title}
                  onClick={() =>
                    void act("item.move", { id: item.id, index: index - 1 })
                  }
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  disabled={index === items.length - 1}
                  aria-label={translateText("Опустить ") + item.title}
                  onClick={() =>
                    void act("item.move", { id: item.id, index: index + 1 })
                  }
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={translateText("Удалить пункт ") + item.title}
                  onClick={() => void act("item.delete", { id: item.id })}
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          ),
        )}
      </div>
      <form
        className="checklist-add"
        onSubmit={async (e) => {
          e.preventDefault();
          if (draft.trim()) {
            await act("item.create", {
              checklistId: checklist.id,
              title: draft,
            });
            setDraft("");
          }
        }}
      >
        <Plus size={15} />
        <input
          aria-label={translateText("Новый пункт: ") + checklist.title}
          placeholder={translateText("Добавить пункт\u2026")}
          value={draft}
          maxLength={2000}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button
          type="submit"
          className="icon-button"
          aria-label={translateText("Сохранить пункт")}
          disabled={!draft.trim()}
        >
          <CornerDownLeft size={15} />
        </button>
      </form>
    </section>
  );
}
