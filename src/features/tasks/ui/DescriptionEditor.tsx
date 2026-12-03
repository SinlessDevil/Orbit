import { RichTextEditor } from "../../../platform/editor/ui/RichTextEditor";
import { useWorkspace } from "../presentation/TasksContext";
import { openExternalLink } from "../../../app/presentation/externalLinks";
import { useTranslator as useT } from "../../../platform/localization/presentation/LanguageProvider";
export function DescriptionEditor({
  cardId,
  content,
}: {
  cardId: string;
  content: string;
}) {
  const { data, act, ask, notify } = useWorkspace(),
    t = useT();
  return (
    <RichTextEditor
      sessionKey={cardId}
      document={content}
      language={data.settings.language}
      label={t("Описание задачи")}
      onChange={(description) =>
        void act("card.update", { id: cardId, description })
      }
      onRequestLink={(initial) =>
        ask({ title: t("Ссылка"), label: t("Адрес"), initial })
      }
      onOpenLink={(url) => void openExternalLink(url, notify)}
    />
  );
}
