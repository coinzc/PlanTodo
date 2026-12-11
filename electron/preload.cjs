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
  chooseBackupDir: () => ipcRenderer.invoke('desktop:choose-backup-dir'),
  writeAutoBackup: (dirPath, jsonContent, dateKey) =>
    ipcRenderer.invoke('desktop:write-auto-backup', { dirPath, jsonContent, dateKey }),
  quit: () => ipcRenderer.send('desktop:quit'),
  onStateChanged: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('desktop:state-changed', listener);
    return () => ipcRenderer.removeListener('desktop:state-changed', listener);
  },
});
