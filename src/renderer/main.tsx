// Renderer composition root: loads the workspace, wires shell state (mode,
// panels, prompts, toasts) and composes the Tasks, Notes, Worlds and Design
// systems.
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { LoaderCircle, PanelsTopLeft } from "lucide-react";
import { ApplicationProviders } from "../app/presentation/ApplicationProviders";
import {
  PageErrorBoundary,
  reportPageErrors,
} from "../app/presentation/PageErrorBoundary";
import { SaveCoordinator } from "../app/presentation/SaveCoordinator";
import { PromptDialog, usePrompt } from "../app/presentation/PromptDialog";
import { Toast } from "../app/presentation/Toast";
import { WorkspaceArchiveAction } from "../app/presentation/WorkspaceArchiveAction";
import { WorldsSidebar } from "../features/worlds/ui/WorldsSidebar";
import { NotesSidebar } from "../features/notes/ui/NotesSidebar";
import { NotesWorkspace } from "../features/notes/ui/NotesWorkspace";
import { WorldsWorkspace } from "../features/worlds/ui/WorldsWorkspace";
import { DesignSidebar } from "../features/design/ui/DesignSidebar";
import { DesignWorkspace } from "../features/design/ui/DesignWorkspace";
import { ResourcesSidebar } from "../features/resources/ui/ResourcesSidebar";
import { ResourcesWorkspace } from "../features/resources/ui/ResourcesWorkspace";
import { useTasksController } from "../features/tasks/presentation/useTasksController";
import { useBoardNavigation } from "../features/tasks/presentation/useBoardNavigation";
import { WorkspaceContext } from "../features/tasks/presentation/TasksContext";
import { BoardNavigation } from "../features/tasks/ui/BoardNavigation";
import { TasksWorkspace } from "../features/tasks/ui/TasksWorkspace";
import { CardDialog } from "../features/tasks/ui/CardDialog";
import { ArchivePanel, TemplatesPanel } from "../features/tasks/ui/Panels";
import { createTranslator } from "../shared/i18n";
import { AppSidebar, type WorkspaceMode } from "./AppSidebar";
import { StoragePanel } from "./StoragePanel";
import { useAgentChanges } from "../app/presentation/useAgentChanges";
import { OrbitBackdrop } from "./OrbitBackdrop";
import { WelcomeScreen } from "./WelcomeScreen";
import { WindowTitleBar } from "./WindowTitleBar";
import { APP_NAME } from "../shared/brand";
import "@fontsource-variable/inter";
import "./styles.css";

type PanelName = "storage" | "archive" | "templates";

function App() {
  const [mode, setMode] = useState<WorkspaceMode>("tasks"),
    [resetVersion, setResetVersion] = useState(0),
    [saves] = useState(() => new SaveCoordinator()),
    [started, setStarted] = useState(false),
    [panel, setPanel] = useState<PanelName | null>(null),
    [templateList, setTemplateList] = useState(""),
    [error, setError] = useState("");
  const tasks = useTasksController(saves);
  const { data, act, enqueue, notify, pending, toast } = tasks;
  const translateText = createTranslator(data?.settings?.language || "ru");
  const prompts = usePrompt();
  const nav = useBoardNavigation({
    data,
    act,
    ask: prompts.ask,
    translate: translateText,
  });

  useEffect(() => {
    tasks
      .reload()
      .then((s) => {
        nav.reset(s);
        setStarted(!s.settings.showWelcome);
      })
      .catch((e) => setError(String(e)));
  }, []);
  useEffect(
    () =>
      window.shell.onClosing(async () => {
        if (document.activeElement instanceof HTMLElement)
          document.activeElement.blur();
        await saves.flush();
      }),
    [saves],
  );
  // An agent (MCP) changed Tasks: show the new state, the open board stays.
  useAgentChanges("tasks", () => void tasks.reload());
  useEffect(() => {
    document.documentElement.lang = data?.settings.language || "ru";
    document.title = APP_NAME;
  }, [data?.settings.language]);

  /** Leaving Design closes its editor, so its unsaved edits are kept first. */
  const changeMode = async (next: WorkspaceMode) => {
    if (mode === "design" && next !== "design") await saves.flush();
    setMode(next);
  };
  const onRestored = async () => {
    setResetVersion((v) => v + 1);
    nav.reset(await tasks.reload());
  };
  const openTemplates = (listId: string) => {
    setTemplateList(listId);
    setPanel("templates");
  };

  const titleBar = <WindowTitleBar title={APP_NAME} />;
  if (error)
    return (
      <>
        {titleBar}
        <div className="startup-error">
          <PanelsTopLeft size={36} />
          <h1>{translateText("Не удалось открыть рабочее место")}</h1>
          <p>{error}</p>
          <button type="button" onClick={() => location.reload()}>
            {translateText("Повторить")}
          </button>
        </div>
      </>
    );
  if (!data)
    return (
      <>
        {titleBar}
        <div className="loading-screen">
          <LoaderCircle className="spinner" size={24} />
          <span>{translateText("Открываем рабочее место…")}</span>
        </div>
      </>
    );
  const { board } = nav;
  return (
    <WorkspaceContext.Provider
      value={{
        data,
        act,
        files: enqueue,
        ask: prompts.ask,
        notify,
        openCard: nav.openCard,
      }}
    >
      <ApplicationProviders
        language={data.settings.language}
        interactions={{ ask: prompts.ask, notify }}
        saves={saves}
        // Every section can link to the others, so all load once started.
        worldsActive={started}
        notesActive={started}
        designActive={started}
        // Nothing links to the library: it is read when first opened.
        resourcesActive={started && mode === "resources"}
        navigation={{
          toCard: (boardId, cardId) => {
            void changeMode("tasks");
            nav.changeBoard(boardId);
            nav.openCard(cardId);
          },
          // Also leaves the welcome screen (an agent's request opens a design).
          toSection: (section) => {
            nav.closeCard();
            setStarted(true);
            void changeMode(section);
          },
        }}
        resetVersion={resetVersion}
      >
        {titleBar}
        {!started ? (
          <WelcomeScreen
            showWelcome={data.settings.showWelcome}
            onShowWelcomeChange={(showWelcome) =>
              void act("settings.update", { showWelcome })
            }
            onStart={() => setStarted(true)}
          />
        ) : (
          <div className="app-shell">
            <AppSidebar
              mode={mode}
              onMode={(next) => void changeMode(next)}
              onHome={() => void saves.flush().then(() => setStarted(false))}
              archiveAction={
                <WorkspaceArchiveAction
                  mode={mode}
                  onTasksArchive={() => setPanel("archive")}
                />
              }
              onSettings={() => setPanel("storage")}
              width={data.settings.sidebarWidth}
              onWidth={(sidebarWidth) =>
                act("settings.update", { sidebarWidth })
              }
            >
              {mode === "tasks" ? (
                <BoardNavigation
                  selectedId={board?.id}
                  onSelect={nav.changeBoard}
                  onNewBoard={() => void nav.newBoard()}
                />
              ) : mode === "notes" ? (
                <NotesSidebar />
              ) : mode === "design" ? (
                <DesignSidebar />
              ) : mode === "resources" ? (
                <ResourcesSidebar />
              ) : (
                <WorldsSidebar />
              )}
            </AppSidebar>
            <div className="workspace-main">
              <OrbitBackdrop lower={mode !== "worlds"} />
              {mode === "worlds" ? (
                <WorldsWorkspace />
              ) : mode === "design" ? (
                <DesignWorkspace />
              ) : mode === "resources" ? (
                <ResourcesWorkspace />
              ) : mode === "notes" ? (
                <NotesWorkspace />
              ) : (
                <TasksWorkspace
                  board={board}
                  pending={pending}
                  filter={nav.filter}
                  onFilter={nav.updateFilter}
                  onNewBoard={() => void nav.newBoard()}
                  onTemplates={openTemplates}
                  onArchive={() => setPanel("archive")}
                />
              )}
            </div>
          </div>
        )}
        {nav.cardId && data.cards.some((c) => c.id === nav.cardId) && (
          <CardDialog
            key={nav.cardId}
            id={nav.cardId}
            onClose={nav.closeCard}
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
            onBoardRestored={nav.changeBoard}
          />
        )}
        {prompts.prompt && (
          <PromptDialog options={prompts.prompt} close={prompts.close} />
        )}
        {toast && <Toast message={toast} onClose={tasks.dismissToast} />}
      </ApplicationProviders>
    </WorkspaceContext.Provider>
  );
}
reportPageErrors();
createRoot(document.getElementById("root")!).render(
  <PageErrorBoundary>
    <App />
  </PageErrorBoundary>,
);
