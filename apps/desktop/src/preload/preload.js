const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cocDesktop', {
  role: ipcRenderer.sendSync('desktop:role'),
  version: ipcRenderer.sendSync('desktop:version'),
  packaged: ipcRenderer.sendSync('desktop:packaged'),
  platform: process.platform,
  openModule: () => ipcRenderer.invoke('desktop:open-module'),
  readModule: filePath => ipcRenderer.invoke('desktop:read-module', filePath),
  openAudio: () => ipcRenderer.invoke('desktop:open-audio'),
  openHelp: () => ipcRenderer.invoke('desktop:open-help'),
  readHelp: () => ipcRenderer.invoke('desktop:read-help'),
  openHelpExternal: () => ipcRenderer.invoke('desktop:open-help-external'),
  openMapStudio: () => ipcRenderer.invoke('desktop:open-map-studio'),
  openPortraitSite: url => ipcRenderer.invoke('desktop:open-portrait-site', url),
  pluginsList: () => ipcRenderer.invoke('desktop:plugins-list'),
  pluginsAdd: () => ipcRenderer.invoke('desktop:plugins-add'),
  pluginsRemove: id => ipcRenderer.invoke('desktop:plugins-remove', id),
  pluginsOpen: id => ipcRenderer.invoke('desktop:plugins-open', id),
  openDataDir: () => ipcRenderer.invoke('desktop:open-data-dir'),
  netInfo: () => ipcRenderer.invoke('desktop:net-info'),
  tunnelStart: provider => ipcRenderer.invoke('desktop:tunnel-start', provider),
  tunnelStop: () => ipcRenderer.invoke('desktop:tunnel-stop'),
  tunnelStatus: () => ipcRenderer.invoke('desktop:tunnel-status'),
  onTunnel: callback => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('desktop:tunnel', handler);
    return () => ipcRenderer.removeListener('desktop:tunnel', handler);
  },
  restartServer: port => ipcRenderer.invoke('desktop:restart-server', port),
  mediaSave: (role, bucket, id, dataUrl) => ipcRenderer.invoke('desktop:media-save', role, bucket, id, dataUrl),
  mediaLoad: (role, bucket, id) => ipcRenderer.invoke('desktop:media-load', role, bucket, id),
  mediaLoadBucket: (role, bucket) => ipcRenderer.invoke('desktop:media-load-bucket', role, bucket),
  mediaDelete: (role, bucket, id) => ipcRenderer.invoke('desktop:media-delete', role, bucket, id),
  mediaPurge: (role, bucket) => ipcRenderer.invoke('desktop:media-purge', role, bucket),
  switchRole: role => ipcRenderer.invoke('desktop:switch-role', role),
  checkUpdate: () => ipcRenderer.invoke('desktop:check-update'),
  downloadUpdate: () => ipcRenderer.invoke('desktop:download-update'),
  installUpdate: () => ipcRenderer.invoke('desktop:install-update'),
  uninstall: () => ipcRenderer.invoke('desktop:uninstall'),
  onUpdate: callback => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('desktop:update', handler);
    return () => ipcRenderer.removeListener('desktop:update', handler);
  }
});
