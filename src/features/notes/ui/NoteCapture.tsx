// Quick capture: type a thought and press Enter to keep it as a note.
// Shift+Enter adds a line; the draft stays local until it is committed.
import { useState } from "react";
import { Feather } from "lucide-react";
import { useNotesModel } from "../presentation/NotesProvider";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";

export function NoteCapture() {
  const vm = useNotesModel(),
    t = useTranslator(),
    [text, setText] = useState(""),
    [saving, setSaving] = useState(false);
  const submit = async () => {
    if (!text.trim() || saving) return;
    setSaving(true);
    if (await vm.actions.capture(text)) setText("");
    setSaving(false);
  };
  return (
    <form
      className="note-capture"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Feather size={17} />
      <textarea
        rows={Math.min(6, text.split("\n").length)}
        aria-label={t("Быстрая заметка")}
        placeholder={t("Записать мысль…")}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void submit();
          }
          if (e.key === "Escape") setText("");
        }}
      />
      {text.trim() && (
        <button type="submit" className="primary" disabled={saving}>
          {t("Сохранить")}
        </button>
      )}
    </form>
  );
}
