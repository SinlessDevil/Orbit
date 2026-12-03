// The window.shell bridge: services of the app shell, not of one section —
// external links, the data folder by category and its cleanup, backup and
// restore, and the close handshake. Sections have their own bridges
// (window.workspace for Tasks, window.notes, window.worlds, window.design).
import type { DataUsage, StorageStats } from "../platform/files/contracts";

export interface ShellBridge {
  openExternal(url: string): Promise<void>;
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
  backup(): Promise<string | null>;
  restore(): Promise<boolean>;
  /** Runs before the window closes (pending saves); returns the unsubscribe. */
  onClosing(callback: () => Promise<void>): () => void;
}
declare global {
  interface Window {
    shell: ShellBridge;
  }
}
