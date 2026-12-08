export interface DesktopBridgeState {
  isDesktop: boolean;
  alwaysOnTop: boolean;
  shortcut: string;
  version: string;
}

export interface PlanDesktopApi {
  isDesktop: boolean;
  getState: () => Promise<DesktopBridgeState>;
  toggleAlwaysOnTop: () => Promise<DesktopBridgeState>;
  updateTrayTooltip: (text: string) => void;
  quit: () => void;
  onStateChanged: (callback: (state: DesktopBridgeState) => void) => () => void;
}

declare global {
  interface Window {
    planDesktop?: PlanDesktopApi;
  }
}

export {};
