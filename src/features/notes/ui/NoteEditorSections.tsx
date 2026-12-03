// Parts of the note editor: color and label pickers, attachments and the
// image lightbox. Views only; changes go through the Notes ViewModel.
import { useEffect, useState } from "react";
import {
  Check,
  ExternalLink,
  FileCode2,
  Image as ImageIcon,
  Palette,
  Paperclip,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { NOTE_COLORS, type Note, type NoteAttachment } from "../contracts";
import { useNotesModel } from "../presentation/NotesProvider";
import { Popover } from "../../../app/presentation/Popover";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import { formatBytes } from "../../../platform/localization/format";
import {
  mediaUrl,
  thumbnailUrl,
} from "../../../platform/files/presentation/media";
import { isHtmlPreviewable } from "../../../platform/preview/contracts";
import { HtmlPreviewDialog } from "../../../platform/preview/ui/HtmlPreviewDialog";
import { colorName } from "./noteColors";

export function NoteColorPicker({ note }: { note: Note }) {
  const vm = useNotesModel(),
    t = useTranslator();
  return (
    <Popover
      className="note-tool"
      ariaLabel={t("Цвет заметки")}
      label={<Palette size={16} />}
    >
      <div
        className="notes-color-row"
        role="group"
        aria-label={t("Цвет заметки")}
      >
        {NOTE_COLORS.map((c) => (
          <button
            type="button"
            key={c}
            className={"notes-swatch note-swatch-" + c}
            aria-label={t(colorName[c])}
            title={t(colorName[c])}
            aria-pressed={note.color === c}
            onClick={() => vm.actions.setColor(note.id, c)}
          />
        ))}
      </div>
    </Popover>
  );
}

export function NoteLabelPicker({ note }: { note: Note }) {
  const vm = useNotesModel(),
    t = useTranslator();
  // Shows the toggled set at once; follows the snapshot when it changes.
  const [local, setLocal] = useState<string[] | null>(null);
  const committed = note.labelIds.join();
  useEffect(() => setLocal(null), [committed]);
  const selected = local ?? note.labelIds;
  const toggle = (id: string) => {
    const next = selected.includes(id)
      ? selected.filter((l) => l !== id)
      : [...selected, id];
    setLocal(next);
    vm.actions.setLabels(note.id, next);
  };
  return (
    <Popover
      className="note-tool"
      panelClassName="label-panel"
      ariaLabel={t("Метки заметки")}
      label={<Tag size={16} />}
    >
      <div className="notes-label-picker">
        <strong>{t("Метки")}</strong>
        {vm.data.labels.length === 0 && <p>{t("Меток пока нет.")}</p>}
        {vm.data.labels.map((l) => (
          <button
            type="button"
            key={l.id}
            role="menuitemcheckbox"
            aria-checked={selected.includes(l.id)}
            onClick={() => toggle(l.id)}
          >
            <span className={"note-chip note-tint-" + l.color}>{l.name}</span>
            {selected.includes(l.id) && <Check size={14} />}
          </button>
        ))}
        <button
          type="button"
          className="text-button"
          onClick={() => void vm.actions.createLabel()}
        >
          {t("Новая метка")}
        </button>
      </div>
    </Popover>
  );
}

export function NoteAttachments({
  note,
  readOnly,
}: {
  note: Note;
  readOnly: boolean;
}) {
  const vm = useNotesModel(),
    t = useTranslator(),
    language = useLanguage(),
    files = vm.attachmentsOf(note.id),
    [viewer, setViewer] = useState<NoteAttachment | null>(null),
    [preview, setPreview] = useState<NoteAttachment | null>(null);
  if (!files.length && readOnly) return null;
  return (
    <section className="note-attachments" aria-label={t("Изображения и файлы")}>
      <h3>
        <Paperclip size={15} />
        {t("Изображения и файлы")}
        <span>{files.length || ""}</span>
      </h3>
      {files.length === 0 ? (
        <p className="notes-hint">
          {t("Перетащите файлы сюда или вставьте картинку из буфера (Ctrl+V).")}
        </p>
      ) : (
        <div className="note-attachment-grid">
          {files.map((a) => {
            const thumb = thumbnailUrl(a.hash, a),
              html = isHtmlPreviewable(a.name);
            return (
              <div className="note-attachment" key={a.id}>
                <button
                  type="button"
                  className="note-attachment-thumb"
                  aria-label={t("Посмотреть ") + a.name}
                  onClick={() =>
                    a.mime.startsWith("image/")
                      ? setViewer(a)
                      : html
                        ? setPreview(a)
                        : void vm.actions.openAttachment(a.id)
                  }
                >
                  {thumb ? (
                    <img src={thumb} alt={a.name} loading="lazy" />
                  ) : html ? (
                    <FileCode2 size={22} />
                  ) : (
                    <Paperclip size={22} />
                  )}
                </button>
                <div className="note-attachment-info">
                  <strong title={a.name}>{a.name}</strong>
                  <span>
                    {formatBytes(a.size, language)}
                    {note.coverId === a.id ? t(" · Обложка") : ""}
                  </span>
                </div>
                {!readOnly && (
                  <div className="note-attachment-actions">
                    {a.mime.startsWith("image/") && (
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={
                          note.coverId === a.id
                            ? t("Убрать обложку")
                            : t("Сделать обложкой")
                        }
                        aria-pressed={note.coverId === a.id}
                        onClick={() =>
                          vm.actions.setCover(
                            note.id,
                            note.coverId === a.id ? null : a.id,
                          )
                        }
                      >
                        <ImageIcon size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={t("Удалить вложение ") + a.name}
                      onClick={() => vm.actions.removeAttachment(a.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {viewer && (
        <div
          className="lightbox"
          role="dialog"
          aria-label={t("Просмотр изображения")}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setViewer(null);
          }}
        >
          <header>
            <span>{viewer.name}</span>
            <button
              type="button"
              onClick={() => void vm.actions.openAttachment(viewer.id)}
            >
              <ExternalLink size={15} />
              {t("Открыть в Windows")}
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={t("Закрыть изображение")}
              onClick={() => setViewer(null)}
            >
              <X size={20} />
            </button>
          </header>
          <img src={mediaUrl(viewer.hash, false)} alt={viewer.name} />
        </div>
      )}
      {preview && (
        <HtmlPreviewDialog
          hash={preview.hash}
          name={preview.name}
          onClose={() => setPreview(null)}
          onOpenExternal={() => void vm.actions.openAttachment(preview.id)}
        />
      )}
    </section>
  );
}
