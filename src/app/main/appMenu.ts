// The application menu. Windows has none (the window strip is the app's own,
// see mainWindow). macOS always shows a menu bar, and its standard keyboard
// shortcuts (Cmd+C/V/X/Z/A, Cmd+Q, Cmd+H, Cmd+W, Cmd+M) work only through menu
// items with those roles; there is deliberately no View menu (no reload and
// no developer tools, as on Windows).
import { app, Menu, type MenuItemConstructorOptions } from "electron";

export function installAppMenu(deps: {
  appName: string;
  version: string;
  t: (message: string, values?: Record<string, string>) => string;
}) {
  if (process.platform !== "darwin") {
    Menu.setApplicationMenu(null);
    return;
  }
  const { t } = deps,
    name = { name: deps.appName };
  // The internal Electron name stays MyWorkspace; About shows the visible one.
  app.setAboutPanelOptions({
    applicationName: deps.appName,
    applicationVersion: deps.version,
  });
  const template: MenuItemConstructorOptions[] = [
    {
      label: deps.appName,
      submenu: [
        { role: "about", label: t("О программе {name}", name) },
        { type: "separator" },
        { role: "hide", label: t("Скрыть {name}", name) },
        { role: "hideOthers", label: t("Скрыть остальные") },
        { role: "unhide", label: t("Показать все") },
        { type: "separator" },
        { role: "quit", label: t("Завершить {name}", name) },
      ],
    },
    {
      label: t("Правка"),
      submenu: [
        { role: "undo", label: t("Отменить") },
        { role: "redo", label: t("Повторить действие") },
        { type: "separator" },
        { role: "cut", label: t("Вырезать") },
        { role: "copy", label: t("Копировать") },
        { role: "paste", label: t("Вставить") },
        { role: "selectAll", label: t("Выбрать все") },
      ],
    },
    {
      role: "window",
      label: t("Окно"),
      submenu: [
        { role: "minimize", label: t("Свернуть") },
        { role: "zoom", label: t("Масштаб") },
        { type: "separator" },
        { role: "close", label: t("Закрыть окно") },
        { type: "separator" },
        { role: "front", label: t("Все окна — на передний план") },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
