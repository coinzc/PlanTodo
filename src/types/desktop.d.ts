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
}

export interface AutoBackupResult {
  ok: boolean;
  filePath?: string;
  error?: string;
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
  quit: () => void;
  onStateChanged: (callback: (state: DesktopBridgeState) => void) => () => void;
}

declare global {
  interface Window {
    planDesktop?: PlanDesktopApi;
  }
}

export {};
