const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cocDesktop', {
  role: ipcRenderer.sendSync('desktop:role'),
  version: ipcRenderer.sendSync('desktop:version'),
  packaged: ipcRenderer.sendSync('desktop:packaged'),
  platform: process.platform,
  openModule: () => ipcRenderer.invoke('desktop:open-module'),
  readModule: filePath => ipcRenderer.invoke('desktop:read-module', filePath),
  openHelp: () => ipcRenderer.invoke('desktop:open-help'),
  switchRole: role => ipcRenderer.invoke('desktop:switch-role', role),
  checkUpdate: () => ipcRenderer.invoke('desktop:check-update'),
  installUpdate: () => ipcRenderer.invoke('desktop:install-update'),
  uninstall: () => ipcRenderer.invoke('desktop:uninstall'),
  onUpdate: callback => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('desktop:update', handler);
    return () => ipcRenderer.removeListener('desktop:update', handler);
  }
});
