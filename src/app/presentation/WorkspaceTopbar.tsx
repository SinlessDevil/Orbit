// Shared top bar of every section: where you are (section / item) and the
// local save state. Sections pass their icon, names and pending count.
import type { ReactNode } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { useTranslator } from "../../platform/localization/presentation/LanguageProvider";

export function WorkspaceTopbar({
  icon,
  section,
  item,
  pending,
}: {
  icon: ReactNode;
  section: string;
  /** Open board, space or view; omitted when nothing is open. */
  item?: string;
  pending: number;
}) {
  const t = useTranslator();
  return (
    <header className="workspace-topbar">
      <div className="workspace-location">
        {icon}
        {section}
        {item !== undefined && (
          <>
            <span>/</span>
            <span>{item}</span>
          </>
        )}
      </div>
      <div className="autosave-state" role="status">
        {pending ? (
          <>
            <LoaderCircle size={13} className="spinner" />
            {t("Сохранение…")}
          </>
        ) : (
          <>
            <Check size={13} />
            {t("Сохранено на компьютере")}
          </>
        )}
      </div>
    </header>
  );
}
