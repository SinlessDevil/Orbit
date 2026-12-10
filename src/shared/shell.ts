// The window.shell bridge: services of the app shell, not of one section —
// external links, the data folder by category and its cleanup, backup and
// restore, agent access (MCP) and the close handshake. Sections have their own bridges
// (window.workspace for Tasks, window.notes, window.worlds, window.design).
import type {
  DataSection,
  DataUsage,
  StorageStats,
} from "../platform/files/contracts";
import type {
  AgentAccessStatus,
  AgentSection,
} from "../platform/agents/contracts";

/** An error the page could not handle, written to data/runtime/app.log. */
export interface PageErrorReport {
  message: string;
  stack?: string;
  /** React components above the one that failed to render. */
  componentStack?: string;
}

/** After removing data: the new usage and the backup made just before. */
export interface RemovalResult {
  usage: DataUsage;
  backup: string;
}

export interface ShellBridge {
  openExternal(url: string): Promise<void>;
  /** Puts plain text on the clipboard (the page itself may not). */
  copyText(text: string): Promise<void>;
  /** Disk usage totals (the older summary; Settings use dataUsage). */
  storage(): Promise<StorageStats>;
  openDataFolder(): Promise<void>;
  /** Deletes stored files nothing refers to. */
  cleanStorage(): Promise<StorageStats>;
  /** The data folder by category (Settings, Data). */
  dataUsage(): Promise<DataUsage>;
  /** Clears card events, note versions and design save history. */
  clearHistory(): Promise<DataUsage>;
  /** Clears previews and opened copies; previews are rebuilt. */
  clearCache(): Promise<DataUsage>;
  deleteBackups(names: string[]): Promise<DataUsage>;
  /** Archived (and trashed) items of these sections for good, after a backup. */
  purgeArchive(sections: DataSection[]): Promise<RemovalResult>;
  /** All data of one section, after a backup; settings stay. */
  clearSection(section: DataSection): Promise<RemovalResult>;
  backup(): Promise<string | null>;
  restore(): Promise<boolean>;
  /** Agent access (MCP): whether it is on and the local port. */
  agents(): Promise<AgentAccessStatus>;
  setAgents(enabled: boolean): Promise<AgentAccessStatus>;
  /** An agent changed a section's data; returns the unsubscribe. */
  onDataChanged(callback: (section: AgentSection) => void): () => void;
  /** Records an error of the page in the application log. */
  reportError(report: PageErrorReport): Promise<void>;
  /** Runs before the window closes (pending saves); returns the unsubscribe. */
  onClosing(callback: () => Promise<void>): () => void;
}
declare global {
  interface Window {
    shell: ShellBridge;
  }
}
