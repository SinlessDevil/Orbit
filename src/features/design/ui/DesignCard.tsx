// One design in the list: title, last edit, size and actions for its state.
import {
  Archive,
  ArchiveRestore,
  Download,
  Pencil,
  PenTool,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import type { DesignDocument } from "../contracts";
import { designState } from "../domain/rules";
import { useDesignModel } from "../presentation/DesignProvider";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import {
  formatBytes,
  formatShortDate,
} from "../../../platform/localization/format";
import { mediaUrl } from "../../../platform/files/presentation/media";

function Action({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={"icon-button" + (danger ? " danger" : "")}
      aria-label={label}
      title={label}
      onClick={(e) => {
        // The card itself opens the design; an action must not.
        e.stopPropagation();
        onClick();
      }}
    >
      {children}
    </button>
  );
}

export function DesignCard({ document: d }: { document: DesignDocument }) {
  const vm = useDesignModel(),
    t = useTranslator(),
    language = useLanguage(),
    a = vm.actions,
    state = designState(d),
    openable = state !== "trashed";
  return (
    <article
      className={"design-card" + (openable ? "" : " is-trashed")}
      tabIndex={openable ? 0 : undefined}
      aria-label={d.title}
      onClick={openable ? () => a.open(d.id) : undefined}
      onKeyDown={(e) => {
        if (openable && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          a.open(d.id);
        }
      }}
    >
      <div className="design-card-cover" aria-hidden="true">
        {d.hasPreview ? (
          <img src={mediaUrl(d.fileHash)} alt="" loading="lazy" />
        ) : (
          <PenTool size={28} strokeWidth={1.3} />
        )}
      </div>
      <div className="design-card-body">
        <h3>{d.title}</h3>
        <p>
          {t("Изменён {date}", {
            date: formatShortDate(d.updatedAt, language),
          })}
          {" · "}
          {formatBytes(d.size, language)}
        </p>
      </div>
      <div className="design-card-actions">
        {state === "trashed" ? (
          <>
            <Action label={t("Восстановить")} onClick={() => void a.restore(d)}>
              <RotateCcw size={15} />
            </Action>
            <Action
              label={t("Удалить навсегда")}
              danger
              onClick={() => void a.remove(d)}
            >
              <X size={15} />
            </Action>
          </>
        ) : (
          <>
            <Action label={t("Переименовать")} onClick={() => void a.rename(d)}>
              <Pencil size={15} />
            </Action>
            <Action
              label={t("Экспорт в .fig")}
              onClick={() => void a.exportFile(d)}
            >
              <Download size={15} />
            </Action>
            <Action
              label={
                state === "archived" ? t("Вернуть из архива") : t("В архив")
              }
              onClick={() => void a.archive(d, state !== "archived")}
            >
              {state === "archived" ? (
                <ArchiveRestore size={15} />
              ) : (
                <Archive size={15} />
              )}
            </Action>
            <Action label={t("В корзину")} onClick={() => void a.trash(d)}>
              <Trash2 size={15} />
            </Action>
          </>
        )}
      </div>
    </article>
  );
}
