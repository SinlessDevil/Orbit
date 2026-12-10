// An item's tags: remove one, type a new one. While a change is being written
// into the manifest the tags shown are the edited ones, so a second quick
// edit builds on the first instead of replacing it; once the last change
// settles they follow the snapshot again.
import { useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import type { ListedResourceItem } from "../contracts";
import { useResourcesModel } from "../presentation/ResourcesProvider";
import { withTag } from "../presentation/resourceSelectors";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";

export function ResourceTagEditor({ item }: { item: ListedResourceItem }) {
  const vm = useResourcesModel(),
    t = useTranslator();
  const [draft, setDraft] = useState(""),
    [edited, setEdited] = useState<string[] | null>(null);
  const changes = useRef(0);
  const tags = edited ?? item.tags;
  const commit = async (next: string[]) => {
    const change = ++changes.current;
    setEdited(next);
    try {
      await vm.actions.setTags(item, next);
    } finally {
      if (changes.current === change) setEdited(null);
    }
  };
  const add = () => {
    const next = withTag(tags, draft);
    setDraft("");
    if (next.length !== tags.length) void commit(next);
  };
  return (
    <div className="resource-tags">
      {tags.map((tag) => (
        <span className="resource-tag" key={tag}>
          {tag}
          <button
            type="button"
            aria-label={t("Убрать тег {0}", { "0": tag })}
            onClick={() => void commit(tags.filter((x) => x !== tag))}
          >
            <X size={11} />
          </button>
        </span>
      ))}
      <label className="resource-tag-add">
        <Plus size={12} />
        <input
          value={draft}
          placeholder={t("тег")}
          aria-label={t("Новый тег")}
          maxLength={60}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") add();
          }}
          onBlur={add}
        />
      </label>
    </div>
  );
}
