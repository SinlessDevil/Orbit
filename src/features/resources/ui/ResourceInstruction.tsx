// The catalog's instruction.md: read as formatted text, edited as Markdown.
import { useState } from "react";
import { Pencil } from "lucide-react";
import { useResourcesModel } from "../presentation/ResourcesProvider";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { useAppInteractions } from "../../../app/presentation/interactions";
import { openExternalLink } from "../../../app/presentation/externalLinks";
import { RichTextView } from "../../../platform/editor/ui/RichTextView";
import { markdownToDocument } from "../../../platform/text/markdownToDocument";

export function ResourceInstruction() {
  const vm = useResourcesModel(),
    t = useTranslator(),
    { notify } = useAppInteractions();
  const [draft, setDraft] = useState<string | null>(null);
  if (vm.instruction === null)
    return <p className="resource-hint">{t("Загрузка…")}</p>;
  if (draft !== null)
    return (
      <div className="resource-instruction is-editing">
        <textarea
          aria-label={t("Инструкция каталога (Markdown)")}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <div className="resource-instruction-actions">
          <button
            type="button"
            className="quiet-button"
            onClick={() => setDraft(null)}
          >
            {t("Отмена")}
          </button>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              if (await vm.actions.saveInstruction(draft)) setDraft(null);
            }}
          >
            {t("Сохранить")}
          </button>
        </div>
      </div>
    );
  return (
    <div className="resource-instruction">
      {vm.instruction.trim() ? (
        <RichTextView
          className="resource-instruction-text"
          document={markdownToDocument(vm.instruction)}
          onOpenLink={(url) => void openExternalLink(url, notify)}
        />
      ) : (
        <p className="resource-hint">
          {t(
            "Инструкции пока нет. Напишите, как переносить ресурсы этого каталога в проект — её прочитает и агент.",
          )}
        </p>
      )}
      <button
        type="button"
        className="quiet-button"
        onClick={() => setDraft(vm.instruction ?? "")}
      >
        <Pencil size={14} />
        {t("Изменить")}
      </button>
      <p className="resource-hint">
        {t("Файл {0} в папке каталога.", { "0": "instruction.md" })}
      </p>
    </div>
  );
}
