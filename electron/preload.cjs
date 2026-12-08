const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('planDesktop', {
  isDesktop: true,
  getState: () => ipcRenderer.invoke('desktop:get-state'),
  toggleAlwaysOnTop: () => ipcRenderer.invoke('desktop:toggle-always-on-top'),
  updateTrayTooltip: (text) => ipcRenderer.send('desktop:update-tray-tooltip', text),
  quit: () => ipcRenderer.send('desktop:quit'),
  onStateChanged: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('desktop:state-changed', listener);
    return () => ipcRenderer.removeListener('desktop:state-changed', listener);
  },
});
