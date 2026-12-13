import type { ThemeMode } from '@/types/domain';

export interface DesktopBridgeState {
  isDesktop: boolean;
  alwaysOnTop: boolean;
  miniMode: boolean;
  fullScreen?: boolean;
  shortcut: string;
  version: string;
  buildCommit?: string;
  isPortable?: boolean;
  titleBarOverride?: { color: string; symbolColor: string } | null;
}

export interface AutoBackupResult {
  ok: boolean;
  filePath?: string;
  error?: string;
}

export type DesktopUpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'up_to_date'
  | 'error';

export interface DesktopUpdateStatus {
  phase: DesktopUpdatePhase;
  currentVersion: string;
  latestVersion?: string;
  percent?: number;
  releaseUrl?: string;
  isPortable: boolean;
  message?: string;
  checkedAt?: string;
}

export interface PlanDesktopApi {
  isDesktop: boolean;
  getState: () => Promise<DesktopBridgeState>;
  toggleAlwaysOnTop: () => Promise<DesktopBridgeState>;
  toggleMiniMode: () => Promise<DesktopBridgeState>;
  toggleFullScreen: () => Promise<DesktopBridgeState>;
  setFullScreen: (flag: boolean) => Promise<DesktopBridgeState>;
  syncTheme: (mode: ThemeMode, isDark: boolean) => void;
  setTitleBarOverlay?: (
    overlay: { color: string; symbolColor: string } | null
  ) => void;
  updateTrayTooltip: (text: string) => void;
  chooseBackupDir: () => Promise<string | null>;
  writeAutoBackup: (
    dirPath: string,
    jsonContent: string,
    dateKey?: string
  ) => Promise<AutoBackupResult>;
  getUpdateStatus?: () => Promise<DesktopUpdateStatus>;
  checkForUpdates?: () => Promise<DesktopUpdateStatus>;
  installUpdate?: () => Promise<{ action: string; url?: string }>;
  setAutoCheckUpdates?: (enabled: boolean) => void;
  onUpdateStatus?: (callback: (status: DesktopUpdateStatus) => void) => () => void;
  quit: () => void;
  onStateChanged: (callback: (state: DesktopBridgeState) => void) => () => void;
}

declare global {
  interface Window {
    planDesktop?: PlanDesktopApi;
  }
}

export {};
