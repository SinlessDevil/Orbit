// Guarded IPC registration: every handler checks that the sender is the main
// frame of the app window on room://app, refuses work during restore/cleanup,
// counts active operations (for the close handshake) and localizes errors.
import {
  ipcMain,
  type BrowserWindow,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
} from "electron";
import { z } from "zod";

export function isAppUrl(value: string) {
  try {
    const u = new URL(value);
    return u.protocol === "room:" && u.hostname === "app" && !u.port;
  } catch {
    return false;
  }
}

export function isAppSender(
  event: IpcMainEvent | IpcMainInvokeEvent,
  window: BrowserWindow | null,
) {
  return (
    event.sender === window?.webContents &&
    !!event.senderFrame &&
    event.senderFrame === event.sender.mainFrame &&
    isAppUrl(event.senderFrame.url)
  );
}

// IPC arguments arrive untyped; each handler validates its own inputs.
export type IpcHandler = (...args: any[]) => unknown;
export type RegisterHandler = (channel: string, fn: IpcHandler) => void;

export function createIpcGuard(deps: {
  window: () => BrowserWindow | null;
  t: (message: string) => string;
  log: (error: unknown) => void;
  /** Called after each operation settles (close handshake check). */
  onSettled: () => void;
}) {
  const { t } = deps;
  const state = {
    active: 0,
    restoring: false,
    cleaning: false,
    backupReaders: 0,
  };

  function fail(error: unknown) {
    deps.log(error);
    if (error instanceof z.ZodError)
      return new Error(
        t(error.issues[0]?.message || "Проверьте введённые данные."),
      );
    return new Error(
      error instanceof Error
        ? t(error.message)
        : t("Не удалось выполнить действие."),
    );
  }

  const handle: RegisterHandler = (channel, fn) => {
    ipcMain.handle(channel, async (event, ...args) => {
      if (!isAppSender(event, deps.window()))
        throw new Error(t("Источник команды не разрешён."));
      if (state.restoring && channel !== "shell:restore")
        throw new Error(t("Дождитесь завершения восстановления."));
      if (state.cleaning)
        throw new Error(t("Дождитесь завершения операции с хранилищем."));
      state.active++;
      try {
        return await fn(...args);
      } catch (e) {
        throw fail(e);
      } finally {
        state.active--;
        deps.onSettled();
      }
    });
  };

  /**
   * Runs work that does not come over IPC (an agent's tool call) under the
   * same rules: refused during restore or cleanup, counted for the close
   * handshake.
   */
  async function run<T>(fn: () => Promise<T>): Promise<T> {
    if (state.restoring)
      throw new Error(t("Дождитесь завершения восстановления."));
    if (state.cleaning)
      throw new Error(t("Дождитесь завершения операции с хранилищем."));
    state.active++;
    try {
      return await fn();
    } finally {
      state.active--;
      deps.onSettled();
    }
  }

  /** Waits until the calling operation is the only one in flight. */
  async function waitForOthers(intervalMs: number) {
    while (state.active > 1)
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  return { state, handle, run, waitForOthers };
}
export type IpcGuard = ReturnType<typeof createIpcGuard>;
