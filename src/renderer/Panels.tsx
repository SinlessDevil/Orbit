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
            aria-label="Закрыть окно"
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
  const { data, act, notify, ask } = useWorkspace();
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
      title="Настройки и хранилище"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="settings-section">
        <h3>Запуск приложения</h3>
        <label className="setting-check">
          <input
            type="checkbox"
            checked={data.settings.showWelcome}
            onChange={(e) =>
              void act("settings.update", { showWelcome: e.target.checked })
            }
          />
          Показывать приветственный экран
        </label>
      </div>
      <div className="settings-section">
        <h3>Данные на диске</h3>
        {stats ? (
          <>
            <div className="storage-total">
              <strong>{bytes(stats.total)}</strong>
              <span>занимают данные приложения</span>
            </div>
            <div className="storage-rows">
              {[
                ["База и тексты", stats.database],
                ["Оригиналы вложений", stats.attachments],
                ["Превью изображений", stats.previews],
                ["Служебные данные", stats.runtime],
                ["Резервные копии в папке данных", stats.backups],
              ].map(([name, n]) => (
                <div key={String(name)}>
                  <span>{name}</span>
                  <span>{bytes(Number(n))}</span>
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
              Открыть папку данных
            </button>
            <div className="storage-unused">
              <span>
                {stats.unusedCount
                  ? `${bytes(stats.unused)} неиспользуемых вложений`
                  : "Неиспользуемых вложений нет"}
              </span>
              <button
                type="button"
                disabled={!!busy || !stats.unusedCount}
                onClick={async () => {
                  if (
                    await ask({
                      title: "Очистить неиспользуемые вложения?",
                      confirm: true,
                      description:
                        "Будут удалены только файлы, на которые больше не ссылается ни одна карточка, включая архив и шаблоны.",
                      submit: "Очистить",
                    })
                  )
                    void task("Очистка…", async () => {
                      setStats(await window.workspace.cleanStorage());
                      notify("Неиспользуемые файлы удалены");
                    });
                }}
              >
                <Trash2 size={14} />
                Очистить
              </button>
            </div>
          </>
        ) : (
          <p className="muted">Подсчитываем размер…</p>
        )}
      </div>
      <div className="settings-section">
        <h3>Резервные копии</h3>
        <p className="muted">
          Полная копия досок, текстов и оригиналов вложений в одном ZIP-архиве.
        </p>
        <div className="settings-actions">
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              void task("Сохраняем копию…", async () => {
                const result = await window.workspace.backup();
                if (result) {
                  notify("Резервная копия сохранена: " + result);
                  await load();
                }
              })
            }
          >
            <Download size={16} />
            Сохранить копию
          </button>
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              void task("Восстанавливаем…", async () => {
                if (await window.workspace.restore()) {
                  await onRestored();
                  notify("Данные восстановлены из копии");
                  await load();
                }
              })
            }
          >
            <Upload size={16} />
            Восстановить
          </button>
        </div>
        <p className="muted">
          Перед восстановлением автоматически сохраняется копия текущих данных.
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
  const { data, act, openCard, notify } = useWorkspace();
  const lists = data.lists.filter((l) => l.boardId === boardId && !l.archived),
    [target, setTarget] = useState(listId || lists[0]?.id || "");
  const templates = data.cards.filter(
    (c) => c.isTemplate && !c.archived && lists.some((l) => l.id === c.listId),
  );
  return (
    <Panel title="Шаблоны карточек" onClose={onClose}>
      <p className="muted">
        Создайте шаблон из любой открытой карточки. Новые задачи получат её
        описание, вложения и чек-листы со снятыми галочками.
      </p>
      {templates.length > 0 ? (
        <>
          <label className="field">
            Создавать в колонке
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
                      notify("Карточка создана из шаблона");
                    }
                  }}
                >
                  Использовать
                </button>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="panel-empty">
          <LayoutTemplate size={32} />
          <h3>Здесь будут ваши заготовки</h3>
          <p>В карточке нажмите «Сохранить шаблон».</p>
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
  const { data, act, ask, openCard } = useWorkspace();
  const [tab, setTab] = useState("cards");
  const lists = data.lists.filter((l) => !boardId || l.boardId === boardId),
    cards = data.cards.filter(
      (c) => c.archived && lists.some((l) => l.id === c.listId),
    );
  return (
    <Panel title="Архив" onClose={onClose}>
      <div className="segmented">
        {[
          ["cards", "Карточки"],
          ["lists", "Колонки"],
          ["boards", "Доски"],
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
                aria-label={"Восстановить " + c.title}
                onClick={() =>
                  void act("card.update", { id: c.id, archived: false })
                }
              >
                <RotateCcw size={16} />
              </button>
              <button
                type="button"
                className="icon-button danger-text"
                aria-label={"Удалить навсегда " + c.title}
                onClick={async () => {
                  if (
                    await ask({
                      title: "Удалить карточку навсегда?",
                      description:
                        "Будут удалены текст, чек-листы и записи этой карточки. Это действие нельзя отменить.",
                      confirm: true,
                      danger: true,
                      submit: "Удалить навсегда",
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
                  Восстановить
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
                  Восстановить
                </button>
              </div>
            ))}
      </div>
      {((tab === "cards" && !cards.length) ||
        (tab === "lists" && !lists.some((l) => l.archived)) ||
        (tab === "boards" && !data.boards.some((b) => b.archived))) && (
        <div className="panel-empty">
          <Archive size={30} />
          <h3>Архив пуст</h3>
          <p>Здесь можно восстановить сохранённые объекты.</p>
        </div>
      )}
    </Panel>
  );
}
