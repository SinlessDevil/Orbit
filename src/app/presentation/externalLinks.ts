// Opening a link from user content in the system browser: one adapter for
// every editor, so Views never call window.workspace themselves. Main checks
// the address; a failure becomes a notification instead of a silent no-op.
export function openExternalLink(
  url: string,
  notify: (message: string) => void,
) {
  return window.workspace.openExternal(url).catch((e) => notify(String(e)));
}
