// "New note" with a template menu: an empty note, a built-in template
// (checklist, plan with progress, game mechanic, retro, trip) or one of the
// user's saved templates.
import { ChevronDown, LayoutTemplate, Plus } from "lucide-react";
import { useNotesModel } from "../presentation/NotesProvider";
import { noteTitle } from "../presentation/noteSelectors";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { Popover } from "../../../app/presentation/Popover";

export function NewNoteMenu() {
  const vm = useNotesModel(),
    t = useTranslator(),
    saved = vm.data.notes.filter((n) => n.isTemplate);
  return (
    <div className="new-note-split">
      <button
        type="button"
        className="primary"
        onClick={() => void vm.actions.createAndOpen()}
      >
        <Plus size={16} />
        {t("Новая заметка")}
      </button>
      <Popover
        className="new-note-more"
        panelClassName="new-note-panel"
        ariaLabel={t("Новая заметка из шаблона")}
        label={<ChevronDown size={16} />}
      >
        <strong>{t("Из шаблона")}</strong>
        {vm.actions.builtInTemplates.map((b) => (
          <button
            type="button"
            key={b.key}
            onClick={() => void vm.actions.createFromBuiltIn(b.key)}
          >
            <span>{t(b.name)}</span>
            <small>{t(b.hint)}</small>
          </button>
        ))}
        {saved.length > 0 && (
          <>
            <hr />
            <strong>{t("Мои шаблоны")}</strong>
            {saved.map((n) => (
              <button
                type="button"
                key={n.id}
                onClick={() => void vm.actions.createFromTemplate(n.id)}
              >
                <span>{noteTitle(n) || t("Без названия")}</span>
              </button>
            ))}
          </>
        )}
        <hr />
        <button type="button" onClick={() => vm.setView({ kind: "templates" })}>
          <span>
            <LayoutTemplate size={14} />
            {t("Все шаблоны")}
          </span>
        </button>
      </Popover>
    </div>
  );
}
