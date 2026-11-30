import { ApplicationProviders } from "../app/presentation/ApplicationProviders";
import { SaveCoordinator } from "../app/presentation/SaveCoordinator";
import { ConstellationsSidebar } from "../features/constellations/ui/ConstellationsSidebar";
import { ConstellationsWorkspace } from "../features/constellations/ui/ConstellationsWorkspace";
import { useT, LanguageSelect } from "./i18n";
import { createTranslator, cardCount } from "../shared/i18n";
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  PanelsTopLeft,
  Orbit,
  Star,
  Plus,
  Search,
  MoreHorizontal,
  Archive,
  LayoutTemplate,
  Settings2,
  HardDrive,
  ChevronRight,
  X,
  Check,
  CheckCheck,
  FolderPlus,
  LoaderCircle,
} from "lucide-react";
import type { Snapshot } from "../shared/types";
import type {
  TasksCommandInput,
  TasksCommandName,
} from "../features/tasks/contracts";
import { WorkspaceContext, type AskOptions } from "./context";
import { BoardCanvas } from "./Board";
import { CardDialog } from "./CardDialog";
import { ArchivePanel, TemplatesPanel, StoragePanel } from "./Panels";
import "./styles.css";
function App() {
  const [mode, setMode] = useState<"tasks" | "constellations">("tasks");
  const [resetVersion, setResetVersion] = useState(0);
  const [saves] = useState(() => new SaveCoordinator());
  const [data, setData] = useState<Snapshot | null>(null),
    [started, setStarted] = useState(false),
    [boardId, setBoardId] = useState<string | null>(null),
    [cardId, setCardId] = useState<string | null>(null),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState("all"),
    [labelId, setLabelId] = useState(""),
    [panel, setPanel] = useState<null | "storage" | "archive" | "templates">(
      null,
    ),
    [templateList, setTemplateList] = useState(""),
    [toast, setToast] = useState(""),
    [error, setError] = useState(""),
    [pending, setPending] = useState(0);
  const translateText = createTranslator(data?.settings?.language || "ru");
  const [prompt, setPrompt] = useState<
    | (AskOptions & {
        resolve: (value: string | null) => void;
      })
    | null
  >(null);
  const queue = useRef(Promise.resolve()),
    toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const notify = (message: string) => {
    setToast(
      message.replace(
        /^Error: Error invoking remote method '[^']+': Error: /,
        "",
      ),
    );
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 6500);
  };
  const ask = (options: AskOptions) =>
    new Promise<string | null>((resolve) => setPrompt({ ...options, resolve }));
  const enqueue = (
    fn: () => Promise<Snapshot | null>,
  ): Promise<Snapshot | null> => {
    setPending((n) => n + 1);
    const result = queue.current
      .then(fn)
      .then((value) => {
        if (value) setData(value);
        return value;
      })
      .catch((e) => {
        notify(e instanceof Error ? e.message : String(e));
        return null;
      })
      .finally(() => setPending((n) => n - 1));
    queue.current = result.then(() => {});
    return result;
  };
  const act = <K extends TasksCommandName>(
    op: K,
    payload: TasksCommandInput<K>,
  ) => enqueue(() => window.workspace.mutate(op, payload));
  const load = async () => {
    const s = await window.workspace.load();
    setData(s);
    setBoardId(s.settings.lastBoardId);
    setStarted(!s.settings.showWelcome);
  };
  useEffect(() => {
    void load().catch((e) => setError(String(e)));
  }, []);
  useEffect(
    () =>
      saves.register("tasks", async () => {
        for (;;) {
          const current = queue.current;
          await current;
          if (current === queue.current) return;
        }
      }),
    [saves],
  );
  useEffect(
    () =>
      window.workspace.onClosing(async () => {
        if (document.activeElement instanceof HTMLElement)
          document.activeElement.blur();
        await saves.flush();
      }),
    [saves],
  );
  useEffect(() => {
    function closeMenus(e: MouseEvent) {
      for (const d of document.querySelectorAll("details[open]"))
        if (!d.contains(e.target as Node)) d.removeAttribute("open");
    }
    document.addEventListener("click", closeMenus);
    return () => document.removeEventListener("click", closeMenus);
  }, []);
  useEffect(() => {
    document.documentElement.lang = data?.settings.language || "ru";
    document.title = translateText("Моё рабочее место");
  }, [data?.settings.language]);
  const board =
    data?.boards.find((b) => b.id === boardId && !b.archived) ||
    data?.boards.find((b) => !b.archived);
  const changeBoard = (id: string) => {
    setBoardId(id);
    setSearch("");
    setStatus("all");
    setLabelId("");
    void act("settings.update", { lastBoardId: id });
  };
  const newBoard = async () => {
    const name = await ask({
      title: translateText("Новая доска"),
      label: translateText("Название доски"),
      initial: "",
      description: translateText(
        "Три стартовые колонки можно переименовать или заменить.",
      ),
    });
    if (name) {
      const result = await act("board.create", { title: name });
      if (result?.settings.lastBoardId) setBoardId(result.settings.lastBoardId);
    }
  };
  const onRestored = async () => {
    setResetVersion((v) => v + 1);
    const s = await window.workspace.load();
    setData(s);
    setBoardId(s.settings.lastBoardId);
    setCardId(null);
    setSearch("");
    setStatus("all");
    setLabelId("");
  };
  if (error)
    return (
      <div className="startup-error">
        <PanelsTopLeft size={36} />
        <h1>{translateText("Не удалось открыть рабочее место")}</h1>
        <p>{error}</p>
        <button type="button" onClick={() => location.reload()}>
          {translateText("Повторить")}
        </button>
      </div>
    );
  if (!data)
    return (
      <div className="loading-screen">
        <LoaderCircle className="spinner" size={24} />
        <span>{translateText("Открываем рабочее место\u2026")}</span>
      </div>
    );
  const closePrompt = (value: string | null) => {
    prompt?.resolve(value);
    setPrompt(null);
  };
  return (
    <WorkspaceContext.Provider
      value={{ data, act, files: enqueue, ask, notify, openCard: setCardId }}
    >
      <ApplicationProviders
        language={data.settings.language}
        interactions={{ ask, notify }}
        saves={saves}
        constellationsActive={started && mode === "constellations"}
        resetVersion={resetVersion}
      >
        {!started ? (
          <main className="welcome-screen">
            <div className="welcome-grid" aria-hidden="true" />
            <div className="welcome-language">
              <LanguageSelect />
            </div>
            <div className="welcome-content">
              <div className="welcome-mark">
                <PanelsTopLeft size={30} strokeWidth={1.4} />
              </div>
              <div className="eyebrow">
                {translateText("ПРОСТРАНСТВО ДЛЯ ВАШИХ ИДЕЙ")}
              </div>
              <h1>{translateText("Моё рабочее место")}</h1>
              <p>
                {translateText(
                  "Собрать мысли. Навести порядок. Довести до конца.",
                )}
              </p>
              <button
                type="button"
                className="welcome-start"
                onClick={() => setStarted(true)}
              >
                {translateText("Начать")}
                <ChevronRight size={17} />
              </button>
              <label className="welcome-skip">
                <input
                  type="checkbox"
                  checked={!data.settings.showWelcome}
                  onChange={(e) =>
                    void act("settings.update", {
                      showWelcome: !e.target.checked,
                    })
                  }
                />
                {translateText("В следующий раз сразу открывать доски")}
              </label>
            </div>
            <footer>
              <span className="local-dot" />
              {translateText("Всё хранится на вашем компьютере")}
            </footer>
          </main>
        ) : (
          <div className="app-shell">
            <aside className="sidebar">
              <button
                type="button"
                className="brand"
                onClick={() => setStarted(false)}
              >
                <span className="brand-mark">
                  <PanelsTopLeft size={20} />
                </span>
                <span>{translateText("Моё пространство")}</span>
              </button>
              <nav
                className="workspace-mode-nav"
                aria-label={translateText("Рабочие пространства")}
              >
                <button
                  type="button"
                  aria-pressed={mode === "tasks"}
                  onClick={() => setMode("tasks")}
                >
                  <PanelsTopLeft size={14} />
                  {translateText("Задачи")}
                </button>
                <button
                  type="button"
                  aria-pressed={mode === "constellations"}
                  onClick={() => setMode("constellations")}
                >
                  <Orbit size={14} />
                  {translateText("Созвездия")}
                </button>
              </nav>
              {mode === "tasks" ? (
                <>
                  {" "}
                  <div className="sidebar-section-label">
                    <span>{translateText("РАБОЧИЕ ДОСКИ")}</span>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={translateText("Создать доску")}
                      onClick={() => void newBoard()}
                    >
                      <Plus size={17} />
                    </button>
                  </div>
                  <nav
                    aria-label={translateText("Доски")}
                    className="board-navigation"
                  >
                    {data.boards.some((b) => b.favorite && !b.archived) && (
                      <div className="nav-section">
                        <span className="nav-section-title">
                          <Star size={12} />
                          {translateText("Избранное")}
                        </span>
                        {data.boards
                          .filter((b) => b.favorite && !b.archived)
                          .map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              className={
                                "board-nav-item " +
                                (b.id === board?.id ? "selected" : "")
                              }
                              onClick={() => changeBoard(b.id)}
                            >
                              <span className="board-marker" />
                              {b.title}
                            </button>
                          ))}
                      </div>
                    )}
                    <div className="nav-section">
                      {data.boards.some((b) => b.favorite && !b.archived) && (
                        <span className="nav-section-title">
                          {translateText("Все доски")}
                        </span>
                      )}
                      {data.boards
                        .filter((b) => !b.archived)
                        .map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            className={
                              "board-nav-item " +
                              (b.id === board?.id ? "selected" : "")
                            }
                            onClick={() => changeBoard(b.id)}
                          >
                            <span className="board-marker" />
                            <span>{b.title}</span>
                            {b.favorite && (
                              <Star size={12} className="nav-star" />
                            )}
                          </button>
                        ))}
                    </div>
                  </nav>
                  <button
                    type="button"
                    className="sidebar-add"
                    onClick={() => void newBoard()}
                  >
                    <Plus size={16} />
                    {translateText("Новая доска")}
                  </button>
                </>
              ) : (
                <ConstellationsSidebar />
              )}
              <div className="sidebar-bottom">
                {mode === "tasks" && (
                  <button type="button" onClick={() => setPanel("archive")}>
                    <Archive size={16} />
                    {translateText("Архив")}
                  </button>
                )}
                <button type="button" onClick={() => setPanel("storage")}>
                  <Settings2 size={16} />
                  {translateText("Настройки и данные")}
                </button>
                <div className="local-status">
                  <span className="local-dot" />
                  {translateText("Локальное пространство")}
                </div>
              </div>
            </aside>
            <div className="workspace-main">
              {mode === "constellations" ? (
                <ConstellationsWorkspace />
              ) : (
                <>
                  <header className="workspace-topbar">
                    <div className="workspace-location">
                      <PanelsTopLeft size={16} />
                      {translateText("Доски")}
                      {board && (
                        <>
                          <span>/</span>
                          <span>{board.title}</span>
                        </>
                      )}
                    </div>
                    <div className="autosave-state" role="status">
                      {pending ? (
                        <>
                          <LoaderCircle size={13} className="spinner" />
                          {translateText("Сохранение\u2026")}
                        </>
                      ) : (
                        <>
                          <Check size={13} />
                          {translateText("Сохранено на компьютере")}
                        </>
                      )}
                    </div>
                  </header>
                  {board ? (
                    <>
                      <div className="board-toolbar">
                        <div className="board-heading">
                          <h1>{board.title}</h1>
                          <button
                            type="button"
                            className={
                              "icon-button favorite " +
                              (board.favorite ? "is-favorite" : "")
                            }
                            aria-label={
                              board.favorite
                                ? translateText("Убрать доску из избранного")
                                : translateText("Добавить доску в избранное")
                            }
                            aria-pressed={board.favorite}
                            onClick={() =>
                              void act("board.update", {
                                id: board.id,
                                favorite: !board.favorite,
                              })
                            }
                          >
                            <Star size={18} />
                          </button>
                        </div>
                        <div className="board-tools">
                          <button
                            type="button"
                            className="quiet-button"
                            onClick={() => {
                              setTemplateList(
                                data.lists.find(
                                  (l) => l.boardId === board.id && !l.archived,
                                )?.id || "",
                              );
                              setPanel("templates");
                            }}
                          >
                            <LayoutTemplate size={15} />
                            {translateText("Шаблоны")}
                          </button>
                          <details className="popover board-menu">
                            <summary aria-label={translateText("Меню доски")}>
                              <MoreHorizontal size={20} />
                            </summary>
                            <div className="popover-panel">
                              <button
                                type="button"
                                onClick={async () => {
                                  const title = await ask({
                                    title: translateText("Название доски"),
                                    label: translateText("Название"),
                                    initial: board.title,
                                  });
                                  if (title)
                                    await act("board.update", {
                                      id: board.id,
                                      title,
                                    });
                                }}
                              >
                                {translateText("Переименовать доску")}
                              </button>
                              <button
                                type="button"
                                onClick={() => setPanel("archive")}
                              >
                                {translateText("Открыть архив")}
                              </button>
                              <hr />
                              <button
                                type="button"
                                onClick={async () => {
                                  if (
                                    await ask({
                                      title: translateText(
                                        "Архивировать доску?",
                                      ),
                                      description: translateText(
                                        "Колонки, задачи и вложения сохранятся. Доску можно восстановить из архива.",
                                      ),
                                      confirm: true,
                                      submit: translateText("В архив"),
                                    })
                                  )
                                    await act("board.update", {
                                      id: board.id,
                                      archived: true,
                                    });
                                }}
                              >
                                {translateText("Архивировать доску")}
                              </button>
                            </div>
                          </details>
                        </div>
                      </div>
                      <div className="board-filterbar">
                        <label className="search-input">
                          <Search size={15} />
                          <input
                            aria-label={translateText("Поиск карточек")}
                            placeholder={translateText("Найти на доске\u2026")}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                          />
                          {search && (
                            <button
                              type="button"
                              className="icon-button"
                              aria-label={translateText("Очистить поиск")}
                              onClick={() => setSearch("")}
                            >
                              <X size={13} />
                            </button>
                          )}
                        </label>
                        <select
                          aria-label={translateText("Фильтр выполнения")}
                          value={status}
                          onChange={(e) => setStatus(e.target.value)}
                        >
                          <option value="all">
                            {translateText("Все задачи")}
                          </option>
                          <option value="open">
                            {translateText("Невыполненные")}
                          </option>
                          <option value="done">
                            {translateText("Выполненные")}
                          </option>
                        </select>
                        {data.labels.some((l) => l.boardId === board.id) && (
                          <select
                            aria-label={translateText("Фильтр по метке")}
                            value={labelId}
                            onChange={(e) => setLabelId(e.target.value)}
                          >
                            <option value="">
                              {translateText("Все метки")}
                            </option>
                            {data.labels
                              .filter((l) => l.boardId === board.id)
                              .map((l) => (
                                <option key={l.id} value={l.id}>
                                  {l.title}
                                </option>
                              ))}
                          </select>
                        )}
                        <span className="board-task-count">
                          {cardCount(
                            data.settings.language,
                            data.cards.filter(
                              (c) =>
                                !c.archived &&
                                !c.isTemplate &&
                                data.lists.some(
                                  (l) =>
                                    l.id === c.listId &&
                                    l.boardId === board.id &&
                                    !l.archived,
                                ),
                            ).length,
                          )}
                        </span>
                      </div>
                      <BoardCanvas
                        key={board.id}
                        boardId={board.id}
                        search={search}
                        status={status}
                        labelId={labelId}
                        onTemplates={(listId) => {
                          setTemplateList(listId);
                          setPanel("templates");
                        }}
                      />
                    </>
                  ) : (
                    <main className="empty-workspace">
                      <div className="empty-mark">
                        <PanelsTopLeft size={32} strokeWidth={1.3} />
                      </div>
                      <span className="eyebrow">
                        {translateText("ВАШЕ ЛИЧНОЕ ПРОСТРАНСТВО")}
                      </span>
                      <h1>{translateText("С чего начнём?")}</h1>
                      <p>
                        {translateText(
                          "Создайте доску для проекта, планов или повседневных дел.",
                        )}
                      </p>
                      <button
                        type="button"
                        className="primary"
                        onClick={() => void newBoard()}
                      >
                        <Plus size={17} />
                        {translateText("Создать первую доску")}
                      </button>
                    </main>
                  )}
                </>
              )}
            </div>
          </div>
        )}
        {cardId && data.cards.some((c) => c.id === cardId) && (
          <CardDialog
            key={cardId}
            id={cardId}
            onClose={() => setCardId(null)}
          />
        )}
        {panel === "storage" && (
          <StoragePanel
            onClose={() => setPanel(null)}
            onRestored={onRestored}
          />
        )}
        {panel === "templates" && board && (
          <TemplatesPanel
            boardId={board.id}
            listId={templateList}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === "archive" && (
          <ArchivePanel
            boardId={board?.id || null}
            onClose={() => setPanel(null)}
            onBoardRestored={changeBoard}
          />
        )}
        {prompt && <Prompt options={prompt} close={closePrompt} />}
        {toast && (
          <div className="toast" role="status">
            <span>{toast}</span>
            <button
              type="button"
              className="icon-button"
              aria-label={translateText("Закрыть сообщение")}
              onClick={() => setToast("")}
            >
              <X size={15} />
            </button>
          </div>
        )}
      </ApplicationProviders>
    </WorkspaceContext.Provider>
  );
}
function Prompt({
  options,
  close,
}: {
  options: AskOptions;
  close: (value: string | null) => void;
}) {
  const translateText = useT();
  const [value, setValue] = useState(options.initial || "");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.select();
  }, []);
  return (
    <div
      className="modal-backdrop prompt-layer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close(null);
      }}
    >
      <form
        className="prompt-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={options.title}
        onSubmit={(e) => {
          e.preventDefault();
          if (options.confirm || value.trim())
            close(options.confirm ? "yes" : value.trim());
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            close(null);
          }
        }}
      >
        <header>
          <h2>{options.title}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label={translateText("Закрыть диалог")}
            onClick={() => close(null)}
          >
            <X size={19} />
          </button>
        </header>
        {options.description && <p className="muted">{options.description}</p>}
        {!options.confirm && (
          <label className="field">
            {options.label || translateText("Название")}
            <input
              ref={input}
              autoFocus
              value={value}
              maxLength={2000}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
        )}
        <footer>
          <button type="button" onClick={() => close(null)}>
            {translateText("Отмена")}
          </button>
          <button
            type="submit"
            className={options.danger ? "destructive" : "primary"}
            disabled={!options.confirm && !value.trim()}
            autoFocus={options.confirm}
          >
            {options.submit ||
              (options.danger
                ? translateText("Удалить")
                : options.confirm
                  ? translateText("Подтвердить")
                  : translateText("Сохранить"))}
          </button>
        </footer>
      </form>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
