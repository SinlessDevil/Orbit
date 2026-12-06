// The renderer's view of the operating system, for wording and modifier keys
// only (no behaviour depends on it). The sandboxed page has no Node process,
// so it reads the browser's own platform string.
export const isMac = /Mac/.test(navigator.platform || navigator.userAgent);

/** A shortcut as the system writes it: "⌘V" on macOS, "Ctrl+V" elsewhere. */
export const shortcut = (key: string) => (isMac ? "⌘" + key : "Ctrl+" + key);

/** The modifier that opens a link from rich text: Cmd on macOS, Ctrl elsewhere. */
export const isLinkModifier = (event: MouseEvent) =>
  isMac ? event.metaKey : event.ctrlKey;
