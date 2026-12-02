// Shared deletion interaction for the card editor and archive. Persistence and
// related-record cleanup stay in the Tasks command and repository transaction.
import { useState } from "react";
import { useWorkspace } from "./TasksContext";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";

export function useDeleteTaskCard() {
  const { act, ask } = useWorkspace();
  const t = useTranslator();
  const [pending, setPending] = useState(false);
  const remove = async (id: string) => {
    if (pending) return false;
    const confirmed = await ask({
      title: t("Удалить карточку навсегда?"),
      description: t(
        "Будут удалены текст, чек-листы и записи этой карточки. Это действие нельзя отменить.",
      ),
      confirm: true,
      danger: true,
      submit: t("Удалить навсегда"),
    });
    if (!confirmed) return false;
    setPending(true);
    try {
      return Boolean(await act("card.delete", { id }));
    } finally {
      setPending(false);
    }
  };
  return { remove, pending };
}
