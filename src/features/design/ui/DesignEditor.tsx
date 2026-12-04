// The open design: our header (back, title, save state, export) over the
// bundled editor in an isolated frame on room-design://editor.
import { useState } from "react";
import {
  ArrowLeft,
  Download,
  History,
  LoaderCircle,
  RotateCcw,
} from "lucide-react";
import type { DesignDocument } from "../contracts";
import { useDesignModel } from "../presentation/DesignProvider";
import { useDesignEditor } from "../presentation/useDesignEditor";
import { DesignHistory } from "./DesignHistory";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";

export function DesignEditor({ document: doc }: { document: DesignDocument }) {
  const vm = useDesignModel(),
    t = useTranslator();
  const editor = useDesignEditor({
    document: doc,
    client: vm.client,
    enqueue: vm.enqueue,
    setEditorFlush: vm.setEditorFlush,
    setEditorAgent: vm.setEditorAgent,
    language: useLanguage(),
  });
  const [historyOpen, setHistoryOpen] = useState(false);
  return (
    <section className="design-editor" aria-label={doc.title}>
      <header className="design-editor-bar">
        <button
          type="button"
          className="quiet-button"
          onClick={() => void vm.actions.close()}
        >
          <ArrowLeft size={15} />
          {t("К макетам")}
        </button>
        <button
          type="button"
          className="design-editor-title"
          title={t("Переименовать")}
          onClick={() => void vm.actions.rename(doc)}
        >
          {doc.title}
        </button>
        <span className="design-editor-state" role="status">
          {editor.unsaved || vm.pending
            ? t("Есть несохранённые изменения")
            : t("Все изменения сохранены")}
        </span>
        <button
          type="button"
          className="quiet-button"
          aria-pressed={historyOpen}
          onClick={() => setHistoryOpen((open) => !open)}
        >
          <History size={15} />
          {t("История")}
        </button>
        <button
          type="button"
          className="quiet-button"
          onClick={() => void vm.actions.exportFile(doc)}
        >
          <Download size={15} />
          {t("Экспорт в .fig")}
        </button>
      </header>
      <div className="design-editor-stage">
        <iframe
          key={editor.frameKey}
          ref={editor.frameRef}
          title={t("Редактор дизайна")}
          // The frame stays visible while loading: a hidden cross-origin frame
          // is not rendered, and the editor waits for its first frames.
          className={editor.status === "ready" ? "is-ready" : ""}
          // allow-same-origin keeps the editor on its own origin
          // (room-design://editor, never the page's room://app): it needs
          // storage, workers and WebAssembly there. allow-downloads is for
          // its PNG/SVG/PDF export; main only lets its own blob: URLs through
          // a save dialog (platform/design-editor/main/designFramePolicy.ts).
          sandbox="allow-scripts allow-same-origin allow-downloads"
          allow="clipboard-read; clipboard-write; local-fonts"
        />
        {editor.status === "loading" && (
          <div className="design-editor-overlay">
            <LoaderCircle className="spinner" size={22} />
            {t("Открываем редактор…")}
          </div>
        )}
        {editor.status === "error" && (
          <div className="design-editor-overlay" role="alert">
            <p>{t(editor.error)}</p>
            <button
              type="button"
              className="quiet-button"
              onClick={editor.reload}
            >
              <RotateCcw size={15} />
              {t("Повторить")}
            </button>
          </div>
        )}
        {historyOpen && (
          <DesignHistory
            document={doc}
            onRestored={editor.reload}
            onClose={() => setHistoryOpen(false)}
          />
        )}
      </div>
    </section>
  );
}
