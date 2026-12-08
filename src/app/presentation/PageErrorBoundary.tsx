// Last line of defence of the page: an error while rendering is written to
// data/runtime/app.log (through window.shell.reportError) and the window shows
// what happened with a reload button instead of going blank. Errors outside
// rendering (events, promises) are reported by reportPageErrors.
import { Component, type ErrorInfo, type ReactNode } from "react";
import { createTranslator, type Language } from "../../shared/i18n";

function report(error: unknown, componentStack?: string) {
  const failure = error instanceof Error ? error : new Error(String(error));
  void window.shell
    .reportError({
      message: failure.message.slice(0, 4000),
      stack: failure.stack?.slice(0, 20000),
      componentStack: componentStack?.slice(0, 20000) || undefined,
    })
    .catch(() => {});
}

/** Reports uncaught errors and rejected promises of the page to the log. */
export function reportPageErrors() {
  window.addEventListener("error", (event) => report(event.error ?? event));
  window.addEventListener("unhandledrejection", (event) =>
    report(event.reason),
  );
}

export class PageErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    report(error, info.componentStack ?? undefined);
  }
  render() {
    if (!this.state.error) return this.props.children;
    // The app sets <html lang> from the settings; the snapshot may be gone.
    const t = createTranslator(
      (document.documentElement.lang === "en" ? "en" : "ru") as Language,
    );
    return (
      <main className="page-error" role="alert">
        <h1>{t("Что-то пошло не так")}</h1>
        <p>
          {t(
            "Окно не смогло отрисоваться. Данные сохранены; ошибка записана в журнал приложения.",
          )}
        </p>
        <pre>{this.state.error.message}</pre>
        <button
          type="button"
          className="primary"
          onClick={() => window.location.reload()}
        >
          {t("Перезагрузить окно")}
        </button>
      </main>
    );
  }
}
