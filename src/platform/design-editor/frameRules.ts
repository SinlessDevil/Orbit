// Pure rules for what the design editor frame may do (see
// main/designFramePolicy.ts, which applies them in main). No Electron here,
// so the rules are tested directly.

/** The editor's origin (DESIGN_SCHEME in registerDesignProtocol.ts). */
const EDITOR_ORIGIN = "room-design://editor";
const EDITOR_PERMISSIONS = new Set([
  "clipboard-read",
  "clipboard-sanitized-write",
  "local-fonts",
]);

/** "scheme://host" of a URL. Node's URL gives custom schemes the origin
 *  "null", so the origin is built from the parts. */
function originOf(url: string | undefined) {
  try {
    const u = new URL(url ?? "");
    return u.protocol + "//" + u.host;
  } catch {
    return "";
  }
}

/** True when a frame at `url` asks for a permission only the editor gets. */
export function isEditorPermission(
  permission: string,
  url: string | undefined,
) {
  return EDITOR_PERMISSIONS.has(permission) && originOf(url) === EDITOR_ORIGIN;
}

/** Downloads the editor starts from its own exported data. */
export function isEditorDownload(url: string) {
  return url.startsWith("blob:" + EDITOR_ORIGIN + "/");
}

const PREVIEW_ORIGIN = "room-preview://html";

/**
 * Whether a child frame now at `from` may navigate to `to`: a blank frame
 * (the app page sets its first address) may open the editor or a preview;
 * after that a frame stays on its own origin.
 */
export function isAllowedFrameNavigation(from: string, to: string) {
  if (to === "about:blank" || to === "about:srcdoc") return true;
  const target = originOf(to);
  if (target !== EDITOR_ORIGIN && target !== PREVIEW_ORIGIN) return false;
  return !from || from.startsWith("about:") || originOf(from) === target;
}
