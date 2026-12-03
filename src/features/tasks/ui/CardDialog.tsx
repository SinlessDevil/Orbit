import { useMotionClose } from "../../../app/presentation/useMotionClose";
import { CompletionToggle } from "./CompletionToggle";
import { CardQuickActions } from "./card-editor/CardQuickActions";
import { useDialogLayer } from "../../../app/presentation/useDialogLayer";
import { useState } from "react";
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
  Trash2,
} from "lucide-react";
import type { Attachment } from "../model";
import { useCardEditor } from "../presentation/useCardEditor";
import { useDeleteTaskCard } from "../presentation/useDeleteTaskCard";
import { useTranslator as useT } from "../../../platform/localization/presentation/LanguageProvider";
import { useWorkspace } from "../presentation/TasksContext";
import { DescriptionEditor } from "./DescriptionEditor";
import { ChecklistSection } from "./card-editor/ChecklistSection";
import { ChecklistsDragArea } from "./card-editor/ChecklistDnd";
import { LabelPicker, CardLabelChips } from "./card-editor/LabelsSection";
import { AttachmentsSection } from "./card-editor/AttachmentsSection";
import { ImageLightbox } from "../../../platform/files/ui/ImageLightbox";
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
  const deletion = useDeleteTaskCard();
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
  const motion = useMotionClose(onClose);
  const close = () => {
    commitTitle();
    motion.close();
  };
  const layer = useDialogLayer(close);
  return (
    <div
      className="modal-backdrop card-layer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        ref={layer}
        className={"card-dialog " + (motion.exiting ? "layer-exiting" : "")}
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
              <CompletionToggle
                large
                done={card.done}
                label={
                  card.done
                    ? translateText("Отметить невыполненной")
                    : translateText("Отметить выполненной")
                }
                onToggle={(done) => act("card.update", { id, done })}
              />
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
            <CardQuickActions editor={editor} />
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
            <ChecklistsDragArea>
              {editor.checklists.map((check) => (
                <ChecklistSection
                  key={check.id}
                  checklist={check}
                  hiddenDone={hideDone[check.id] || false}
                  toggleHidden={() =>
                    setHideDone({
                      ...hideDone,
                      [check.id]: !hideDone[check.id],
                    })
                  }
                />
              ))}
            </ChecklistsDragArea>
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
                  if (await editor.toggleArchived()) close();
                }}
              >
                <Archive size={15} />
                {card.archived
                  ? translateText("Восстановить")
                  : translateText("В архив")}
              </button>
              <button
                type="button"
                className="danger-text"
                disabled={deletion.pending}
                onClick={async () => {
                  if (await deletion.remove(id)) onClose();
                }}
              >
                <Trash2 size={15} />
                {translateText("Удалить")}
              </button>
            </footer>
          </main>
          <JournalPanel cardId={id} />
        </div>
      </section>
      {viewer && (
        <ImageLightbox
          hash={viewer.blobHash}
          name={viewer.name}
          onClose={() => setViewer(null)}
          onOpenExternal={() => editor.openAttachment(viewer.id)}
        />
      )}
    </div>
  );
}
