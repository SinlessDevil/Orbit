// Public contract of the Design system: design documents (.fig files kept in
// the shared file storage), typed commands and the renderer bridge. The
// editor itself is the bundled design editor (platform/design-editor).
export interface DesignDocument {
  id: string;
  title: string;
  /** The current .fig file in the shared storage (SHA-256). */
  fileHash: string;
  /** Size of that file in bytes. */
  size: number;
  /** Whether that file has a picture in the shared previews (room://media). */
  hasPreview: boolean;
  /** Custom order in the list; smaller comes first. */
  position: number;
  archivedAt: string | null;
  /** Set while in the trash; it keeps archivedAt for restore. */
  trashedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface DesignSnapshot {
  documents: DesignDocument[];
}
/** An earlier saved file of a document, kept by the save history. */
export interface DesignVersion {
  id: string;
  documentId: string;
  fileHash: string;
  size: number;
  hasPreview: boolean;
  /** When this file stopped being the current one. */
  createdAt: string;
}
export type DesignCommand =
  | { type: "document.rename"; id: string; title: string }
  | { type: "document.archive"; id: string; archived: boolean }
  | { type: "document.trash"; id: string }
  | { type: "document.restore"; id: string }
  /** Permanent; only for a document in the trash. */
  | { type: "document.delete"; id: string }
  | { type: "trash.empty" }
  /** Archived and trashed designs for good, with their history (Settings). */
  | { type: "archive.purge" }
  /** Every design (Settings, delete all designs). */
  | { type: "data.clear" }
  /** Makes an earlier file current again; the current one joins the history. */
  | { type: "version.restore"; id: string; versionId: string };
/** One call of a bundled editor tool (its name and arguments, as its
 *  manifest design-editor/agent-tools.json describes them). */
export interface DesignEditorCall {
  tool: string;
  args: Record<string, unknown>;
}
/** An agent's calls on one design, run by the window in the editor. */
export interface DesignAgentRequest {
  id: string;
  designId: string;
  calls: DesignEditorCall[];
  /** Keep the document as a new version after the calls (they edit it). */
  save: boolean;
}
/** The window's answer: each call's result in order, or the error. */
export type DesignAgentReply =
  { id: string; results: unknown[] } | { id: string; error: string };
/** A small copy of an image the editor shows at a distance, asked for by the
 *  SHA-256 of the image's bytes and the copy's longest edge. */
export interface DesignImagePreviewKey {
  hash: string;
  edge: number;
}
export interface DesignImagePreview {
  /** The copy as the editor encoded it (WebP or PNG). */
  bytes: Uint8Array;
  /** The size of the original image. */
  originalWidth: number;
  originalHeight: number;
}
export interface DesignClient {
  load(): Promise<DesignSnapshot>;
  execute(command: DesignCommand): Promise<DesignSnapshot>;
  /** A new empty design; the renderer chooses the id to open it at once. */
  create(id: string, title: string): Promise<DesignSnapshot>;
  /** The document's current .fig file. */
  file(id: string): Promise<Uint8Array>;
  /** Keeps a new version of the document's file (from the editor's save). */
  save(id: string, bytes: Uint8Array): Promise<DesignSnapshot>;
  /** The document's save history, newest first. */
  versions(id: string): Promise<DesignVersion[]>;
  /** Imports .fig files the user picks; null if cancelled. */
  importFiles(): Promise<DesignSnapshot | null>;
  /** Writes the .fig to a place the user picks; null if cancelled. */
  exportFile(id: string): Promise<string | null>;
  /** Whether the bundled editor is present (built with build:design-editor). */
  editorAvailable(): Promise<boolean>;
  /** An agent asks to run editor tools on a design; returns unsubscribe. */
  onAgentRequest(callback: (request: DesignAgentRequest) => void): () => void;
  /** Answers an agent request. */
  agentReply(reply: DesignAgentReply): Promise<void>;
  /** A kept copy of an image for the editor; null if there is none yet. */
  imagePreview(key: DesignImagePreviewKey): Promise<DesignImagePreview | null>;
  /** Keeps a copy the editor made, for the next opening (a cache). */
  keepImagePreview(
    key: DesignImagePreviewKey,
    preview: DesignImagePreview,
  ): Promise<void>;
}
declare global {
  interface Window {
    design: DesignClient;
  }
}
