import { useEffect, useState } from "react";
import {
  X,
  Check,
  CheckSquare,
  AlignLeft,
  Paperclip,
  CalendarDays,
  Archive,
  Copy,
  LayoutTemplate,
} from "lucide-react";
import type { Attachment } from "../../../shared/types";
import { useCardEditor } from "../presentation/useCardEditor";
import { useTranslator as useT } from "../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../presentation/TasksContext";
import { DescriptionEditor } from "./DescriptionEditor";
import { ChecklistSection } from "./card-editor/ChecklistSection";
import { LabelPicker, CardLabelChips } from "./card-editor/LabelsSection";
import {
  AttachmentsSection,
  ImageViewer,
} from "./card-editor/AttachmentsSection";
import { JournalPanel } from "./card-editor/JournalPanel";

/** Card editor shell: layout, keyboard/paste/drop handling and section composition. */
export function CardDialog({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const translateText = useT();
  const { data, act, ask, files, notify, openCard } = useWorkspace();
  const editor = useCardEditor(id, {
    data,
    act,
    enqueue: files,
    notify,
    openCard,
    translate: translateText,
  });
  const { card, board } = editor;
  const [title, setTitle] = useState(card.title),
    [viewer, setViewer] = useState<Attachment | null>(null),
    [hideDone, setHideDone] = useState<Record<string, boolean>>({});
  const commitTitle = () => setTitle(editor.commitTitle(title));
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
            void editor.pasteImage();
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
            void editor.dropFiles(Array.from(e.dataTransfer.files));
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
              onChange={(e) => void editor.moveToList(e.target.value)}
            >
              {editor.boardLists.map((l) => (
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
                onClick={() => void editor.toggleDone()}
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
            </div>
            <CardLabelChips cardId={id} />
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
            {editor.checklists.map((check) => (
              <ChecklistSection
                key={check.id}
                checklist={check}
                hiddenDone={hideDone[check.id] || false}
                toggleHidden={() =>
                  setHideDone({ ...hideDone, [check.id]: !hideDone[check.id] })
                }
              />
            ))}
            <AttachmentsSection editor={editor} onView={setViewer} />
            <footer className="card-footer">
              <button type="button" onClick={() => void editor.copy(false)}>
                <Copy size={15} />
                {translateText("Копировать")}
              </button>
              <button type="button" onClick={() => void editor.copy(true)}>
                <LayoutTemplate size={15} />
                {translateText("Сохранить шаблон")}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await editor.toggleArchived();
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
          <JournalPanel cardId={id} />
        </div>
      </section>
      {viewer && (
        <ImageViewer
          attachment={viewer}
          onClose={() => setViewer(null)}
          onOpenExternal={editor.openAttachment}
        />
      )}
    </div>
  );
}
