const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('planDesktop', {
  isDesktop: true,
  getState: () => ipcRenderer.invoke('desktop:get-state'),
  toggleAlwaysOnTop: () => ipcRenderer.invoke('desktop:toggle-always-on-top'),
  toggleMiniMode: () => ipcRenderer.invoke('desktop:toggle-mini-mode'),
  toggleFullScreen: () => ipcRenderer.invoke('desktop:toggle-fullscreen'),
  setFullScreen: (flag) => ipcRenderer.invoke('desktop:set-fullscreen', Boolean(flag)),
  syncTheme: (mode, isDark) => ipcRenderer.send('desktop:sync-theme', { mode, isDark }),
  setTitleBarOverlay: (overlay) =>
    ipcRenderer.send('desktop:set-titlebar-overlay', overlay),
  updateTrayTooltip: (text) => ipcRenderer.send('desktop:update-tray-tooltip', text),
  notify: (title, body) => ipcRenderer.send('desktop:notify', { title, body }),
  onOpenQuickCapture: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('desktop:open-quick-capture', listener);
    return () => ipcRenderer.removeListener('desktop:open-quick-capture', listener);
  },
  finishQuickCapture: (submitted) =>
    ipcRenderer.send('desktop:finish-quick-capture', Boolean(submitted)),
  chooseBackupDir: () => ipcRenderer.invoke('desktop:choose-backup-dir'),
  writeAutoBackup: (dirPath, jsonContent, dateKey) =>
    ipcRenderer.invoke('desktop:write-auto-backup', { dirPath, jsonContent, dateKey }),
  readAutoBackup: (dirPath) => ipcRenderer.invoke('desktop:read-auto-backup', dirPath),
  fetchRemote: (req) => ipcRenderer.invoke('desktop:fetch-remote', req),
  getUpdateStatus: () => ipcRenderer.invoke('desktop:update-get-status'),
  checkForUpdates: () => ipcRenderer.invoke('desktop:update-check'),
  installUpdate: () => ipcRenderer.invoke('desktop:update-install'),
  setAutoCheckUpdates: (enabled) =>
    ipcRenderer.send('desktop:update-set-auto', Boolean(enabled)),
  onUpdateStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('desktop:update-status', listener);
    return () => ipcRenderer.removeListener('desktop:update-status', listener);
  },
  quit: () => ipcRenderer.send('desktop:quit'),
  onStateChanged: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('desktop:state-changed', listener);
    return () => ipcRenderer.removeListener('desktop:state-changed', listener);
  },
});
