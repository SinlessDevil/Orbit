import { useSaveCoordinator } from "../app/presentation/SaveCoordinator";
import { useT, LanguageSelect } from "./i18n";
import { useEffect, useState } from "react";
import {
  X,
  Plus,
  FolderOpen,
  Download,
  Upload,
  Trash2,
  HardDrive,
  LayoutTemplate,
  Archive,
  RotateCcw,
  Check,
  FileImage,
  Database,
  Files,
  ChevronRight,
} from "lucide-react";
import { useWorkspace, bytes } from "./context";
import type { StorageStats } from "../shared/types";
export function Panel({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const translateText = useT();
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".prompt-layer"))
        onClose();
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onClose]);
  return (
    <div
      className="modal-backdrop panel-layer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className={"panel-dialog " + (wide ? "wide" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <h2>{title}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label={translateText("Закрыть окно")}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        <div className="panel-body">{children}</div>
      </section>
    </div>
  );
}
export function StoragePanel({
  onClose,
  onRestored,
}: {
  onClose: () => void;
  onRestored: () => Promise<void>;
}) {
  const translateText = useT();
  const { data, act, notify, ask } = useWorkspace();
  const saves = useSaveCoordinator();
  const [stats, setStats] = useState<StorageStats | null>(null),
    [busy, setBusy] = useState("");
  const load = () =>
    window.workspace
      .storage()
      .then(setStats)
      .catch((e) => notify(String(e)));
  useEffect(() => {
    void load();
  }, []);
  async function task(name: string, fn: () => Promise<void>) {
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      notify(String(e));
    } finally {
      setBusy("");
    }
  }
  return (
    <Panel
      title={translateText("Настройки и хранилище")}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="settings-section">
        <h3>{translateText("Язык интерфейса")}</h3>
        <LanguageSelect />
      </div>
      <div className="settings-section">
        <h3>{translateText("Запуск приложения")}</h3>
        <label className="setting-check">
          <input
            type="checkbox"
            checked={data.settings.showWelcome}
            onChange={(e) =>
              void act("settings.update", { showWelcome: e.target.checked })
            }
          />
          {translateText("Показывать приветственный экран")}
        </label>
      </div>
      <div className="settings-section">
        <h3>{translateText("Данные на диске")}</h3>
        {stats ? (
          <>
            <div className="storage-total">
              <strong>{bytes(stats.total, data.settings.language)}</strong>
              <span>{translateText("занимают данные приложения")}</span>
            </div>
            <div className="storage-rows">
              {[
                [translateText("База и тексты"), stats.database],
                [translateText("Оригиналы вложений"), stats.attachments],
                [translateText("Превью изображений"), stats.previews],
                [translateText("Служебные данные"), stats.runtime],
                [
                  translateText("Резервные копии в папке данных"),
                  stats.backups,
                ],
              ].map(([name, n]) => (
                <div key={String(name)}>
                  <span>{name}</span>
                  <span>{bytes(Number(n), data.settings.language)}</span>
                </div>
              ))}
            </div>
            <p className="data-path">{stats.dataPath}</p>
            <button
              type="button"
              disabled={!!busy}
              onClick={() =>
                void window.workspace
                  .openDataFolder()
                  .catch((e) => notify(String(e)))
              }
            >
              <FolderOpen size={16} />
              {translateText("Открыть папку данных")}
            </button>
            <div className="storage-unused">
              <span>
                {stats.unusedCount
                  ? translateText("{0} неиспользуемых вложений", {
                      "0": bytes(stats.unused, data.settings.language),
                    })
                  : translateText("Неиспользуемых вложений нет")}
              </span>
              <button
                type="button"
                disabled={!!busy || !stats.unusedCount}
                onClick={async () => {
                  if (
                    await ask({
                      title: translateText("Очистить неиспользуемые вложения?"),
                      confirm: true,
                      description: translateText(
                        "Будут удалены только файлы, которые не используются в задачах и созвездиях, включая архив и шаблоны.",
                      ),
                      submit: translateText("Очистить"),
                    })
                  )
                    void task(translateText("Очистка\u2026"), async () => {
                      await saves.flush();
                      setStats(await window.workspace.cleanStorage());
                      notify(translateText("Неиспользуемые файлы удалены"));
                    });
                }}
              >
                <Trash2 size={14} />
                {translateText("Очистить")}
              </button>
            </div>
          </>
        ) : (
          <p className="muted">{translateText("Подсчитываем размер\u2026")}</p>
        )}
      </div>
      <div className="settings-section">
        <h3>{translateText("Резервные копии")}</h3>
        <p className="muted">
          {translateText(
            "Полная копия досок, текстов и оригиналов вложений в одном ZIP-архиве.",
          )}
        </p>
        <div className="settings-actions">
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              void task(translateText("Сохраняем копию\u2026"), async () => {
                await saves.flush();
                const result = await window.workspace.backup();
                if (result) {
                  notify(translateText("Резервная копия сохранена: ") + result);
                  await load();
                }
              })
            }
          >
            <Download size={16} />
            {translateText("Сохранить копию")}
          </button>
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              void task(translateText("Восстанавливаем\u2026"), async () => {
                await saves.flush();
                if (await window.workspace.restore()) {
                  await onRestored();
                  notify(translateText("Данные восстановлены из копии"));
                  await load();
                }
              })
            }
          >
            <Upload size={16} />
            {translateText("Восстановить")}
          </button>
        </div>
        <p className="muted">
          {translateText(
            "Перед восстановлением автоматически сохраняется копия текущих данных.",
          )}
        </p>
        {busy && (
          <p className="save-state" role="status">
            {busy}
          </p>
        )}
      </div>
    </Panel>
  );
}
export function TemplatesPanel({
  boardId,
  listId,
  onClose,
}: {
  boardId: string;
  listId: string;
  onClose: () => void;
}) {
  const translateText = useT();
  const { data, act, openCard, notify } = useWorkspace();
  const lists = data.lists.filter((l) => l.boardId === boardId && !l.archived),
    [target, setTarget] = useState(listId || lists[0]?.id || "");
  const templates = data.cards.filter(
    (c) => c.isTemplate && !c.archived && lists.some((l) => l.id === c.listId),
  );
  return (
    <Panel title={translateText("Шаблоны карточек")} onClose={onClose}>
      <p className="muted">
        {translateText(
          "Создайте шаблон из любой открытой карточки. Новые задачи получат её описание, вложения и чек-листы со снятыми галочками.",
        )}
      </p>
      {templates.length > 0 ? (
        <>
          <label className="field">
            {translateText("Создавать в колонке")}
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          </label>
          <div className="entity-list">
            {templates.map((t) => (
              <div className="entity-row" key={t.id}>
                <LayoutTemplate size={18} />
                <button
                  className="entity-title"
                  type="button"
                  onClick={() => {
                    onClose();
                    openCard(t.id);
                  }}
                >
                  {t.title}
                </button>
                <button
                  type="button"
                  disabled={!target}
                  onClick={async () => {
                    const before = new Set(data.cards.map((c) => c.id)),
                      result = await act("card.copy", {
                        id: t.id,
                        listId: target,
                        asTemplate: false,
                      });
                    if (result) {
                      const fresh = result.cards.find((c) => !before.has(c.id));
                      onClose();
                      if (fresh) openCard(fresh.id);
                      notify(translateText("Карточка создана из шаблона"));
                    }
                  }}
                >
                  {translateText("Использовать")}
                </button>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="panel-empty">
          <LayoutTemplate size={32} />
          <h3>{translateText("Здесь будут ваши заготовки")}</h3>
          <p>
            {translateText("В карточке нажмите \u00ABСохранить шаблон\u00BB.")}
          </p>
        </div>
      )}
    </Panel>
  );
}
export function ArchivePanel({
  boardId,
  onClose,
  onBoardRestored,
}: {
  boardId: string | null;
  onClose: () => void;
  onBoardRestored: (id: string) => void;
}) {
  const translateText = useT();
  const { data, act, ask, openCard } = useWorkspace();
  const [tab, setTab] = useState("cards");
  const lists = data.lists.filter((l) => !boardId || l.boardId === boardId),
    cards = data.cards.filter(
      (c) => c.archived && lists.some((l) => l.id === c.listId),
    );
  return (
    <Panel title={translateText("Архив")} onClose={onClose}>
      <div className="segmented">
        {[
          ["cards", translateText("Карточки")],
          ["lists", translateText("Колонки")],
          ["boards", translateText("Доски")],
        ].map(([id, label]) => (
          <button
            type="button"
            aria-pressed={tab === id}
            key={id}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="entity-list">
        {tab === "cards" &&
          cards.map((c) => (
            <div className="entity-row" key={c.id}>
              <Archive size={16} />
              <button
                type="button"
                className="entity-title"
                onClick={() => {
                  onClose();
                  openCard(c.id);
                }}
              >
                {c.title}
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={translateText("Восстановить ") + c.title}
                onClick={() =>
                  void act("card.update", { id: c.id, archived: false })
                }
              >
                <RotateCcw size={16} />
              </button>
              <button
                type="button"
                className="icon-button danger-text"
                aria-label={translateText("Удалить навсегда ") + c.title}
                onClick={async () => {
                  if (
                    await ask({
                      title: translateText("Удалить карточку навсегда?"),
                      description: translateText(
                        "Будут удалены текст, чек-листы и записи этой карточки. Это действие нельзя отменить.",
                      ),
                      confirm: true,
                      danger: true,
                      submit: translateText("Удалить навсегда"),
                    })
                  )
                    await act("card.delete", { id: c.id });
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        {tab === "lists" &&
          lists
            .filter((l) => l.archived)
            .map((l) => (
              <div className="entity-row" key={l.id}>
                <Archive size={16} />
                <span className="entity-title">{l.title}</span>
                <button
                  type="button"
                  onClick={() =>
                    void act("list.update", { id: l.id, archived: false })
                  }
                >
                  <RotateCcw size={14} />
                  {translateText("Восстановить")}
                </button>
              </div>
            ))}
        {tab === "boards" &&
          data.boards
            .filter((b) => b.archived)
            .map((b) => (
              <div className="entity-row" key={b.id}>
                <Archive size={16} />
                <span className="entity-title">{b.title}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await act("board.update", { id: b.id, archived: false });
                    onBoardRestored(b.id);
                  }}
                >
                  <RotateCcw size={14} />
                  {translateText("Восстановить")}
                </button>
              </div>
            ))}
      </div>
      {((tab === "cards" && !cards.length) ||
        (tab === "lists" && !lists.some((l) => l.archived)) ||
        (tab === "boards" && !data.boards.some((b) => b.archived))) && (
        <div className="panel-empty">
          <Archive size={30} />
          <h3>{translateText("Архив пуст")}</h3>
          <p>
            {translateText("Здесь можно восстановить сохранённые объекты.")}
          </p>
        </div>
      )}
    </Panel>
  );
}
