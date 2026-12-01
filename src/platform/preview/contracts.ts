// HTML preview: shared contract between main (protocol) and renderer (viewer).
// Previews show a self-contained HTML attachment in an isolated, offline frame.

export const PREVIEW_SCHEME = "room-preview";
export const PREVIEW_ESCAPE_CHANNEL = "preview:escape";

export interface HtmlPreviewBridge {
  onEscape(callback: () => void): () => void;
}

declare global {
  interface Window {
    htmlPreview: HtmlPreviewBridge;
  }
}

/** Only attachments saved with an .html/.htm name are previewable. */
export const isHtmlPreviewable = (name: string) =>
  /\.html?$/i.test(name.trim());

export const previewUrl = (hash: string) => `${PREVIEW_SCHEME}://html/${hash}`;

/**
 * Policy for previewed documents: inline scripts and styles run, but nothing
 * may be fetched, submitted or embedded from outside the document itself.
 */
export const PREVIEW_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "media-src data: blob:",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-src 'none'",
  "object-src 'none'",
].join("; ");
