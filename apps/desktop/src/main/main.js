const { app, BrowserWindow, ipcMain, dialog, shell, utilityProcess, protocol } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { findUninstaller, uninstallArguments } = require('./uninstall');

const ROOT = __dirname;
const RENDERER = path.join(ROOT, '..', 'renderer');
const SERVER_ASAR = path.join(ROOT, '..', 'server', 'server.js');
const SERVER = app.isPackaged ? SERVER_ASAR.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1') : SERVER_ASAR;
const ICON = path.join(ROOT, '..', '..', 'resources', 'coc-tool.ico');
const ROLES = new Set(['kp', 'pl', 'ob']);
const moduleFiles = new Set();
const SERVER_PORT = 7788;
let win = null;
let role = 'kp';
let server = null;
let serverStarting = null;
let stopping = false;

app.setName('跑团助手');
if (process.platform === 'win32') app.setAppUserModelId('com.mortaltwo.coc-assistant');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

function dataDir() {
  return path.join(app.getPath('userData'), 'server');
}

function stopServer() {
  if (!server) return Promise.resolve();
  const child = server;
  server = null;
  return new Promise(resolve => {
    const done = () => resolve();
    const timer = setTimeout(done, 2500);
    child.once('exit', () => { clearTimeout(timer); done(); });
    try { child.postMessage({ type: 'shutdown' }); } catch (_) { try { child.kill(); } catch (_) {} }
  });
}

async function startServer() {
  if (server) return { ok: true, port: SERVER_PORT };
  if (serverStarting) return serverStarting;
  serverStarting = new Promise(resolve => {
    fs.mkdirSync(dataDir(), { recursive: true });
    const child = utilityProcess.fork(SERVER, [], {
      serviceName: 'COC sync server',
      cwd: path.dirname(SERVER),
      env: {
        ...process.env,
        PORT: String(SERVER_PORT),
        COC_STORE: path.join(dataDir(), 'coc_rooms.json'),
        COC_LOG: path.join(dataDir(), 'server.log')
      },
      stdio: 'pipe'
    });
    let settled = false;
    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (result.ok) server = child;
      else {
        console.error('同步服务器启动失败：' + (result.error || '未知错误'));
        server = null;
        try { child.kill(); } catch (_) {}
      }
      resolve(result);
    };
    const timer = setTimeout(() => finish({ ok: false, error: '服务器启动超时，请查看 server.log' }), 8000);
    child.stdout.on('data', chunk => {
      if (String(chunk).includes('同步服务器已启动')) finish({ ok: true, port: SERVER_PORT });
    });
    child.stderr.on('data', chunk => {
      if (!settled) finish({ ok: false, error: String(chunk).trim() || '服务器启动失败' });
    });
    child.on('exit', code => {
      if (server === child) server = null;
      if (!settled) finish({ ok: false, error: '服务器已退出（' + code + '），请查看 server.log' });
    });
  }).catch(error => {
    console.error('同步服务器启动失败：' + error.message);
    return { ok: false, error: error.message };
  }).finally(() => { serverStarting = null; });
  return serverStarting;
}

function pageUrl(name, selectedRole = role) {
  const query = selectedRole ? '?role=' + encodeURIComponent(selectedRole) : '';
  return 'app://coc/' + encodeURIComponent(name) + query;
}

function sendUpdate(state) {
  if (win && !win.isDestroyed()) win.webContents.send('desktop:update', state);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 760,
    minHeight: 600,
    title: '跑团助手',
    icon: ICON,
    backgroundColor: '#0d0b10',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(ROOT, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('app://coc/')) event.preventDefault();
  });
  win.webContents.on('will-attach-webview', event => event.preventDefault());
  win.on('closed', () => { win = null; });
  win.loadURL(pageUrl('launcher.html', ''));
}

async function switchRole(next) {
  if (!next) {
    if (win) win.loadURL(pageUrl('launcher.html', ''));
    return;
  }
  role = ROLES.has(next) ? next : 'kp';
  if (role === 'kp') {
    const result = await startServer();
    if (!result.ok && win) {
      dialog.showErrorBox('同步服务器启动失败', result.error + '\n\n仍可进入守密人端使用单机功能。');
    }
  }
  if (win) win.loadURL(pageUrl('console.html'));
}

function registerIpc() {
  ipcMain.on('desktop:role', event => { event.returnValue = role; });
  ipcMain.on('desktop:version', event => { event.returnValue = app.getVersion(); });
  ipcMain.on('desktop:packaged', event => { event.returnValue = app.isPackaged; });
  ipcMain.handle('desktop:uninstall', async () => {
    if (!app.isPackaged) return { ok: false, message: '开发模式不提供卸载入口' };
    const result = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['取消', '卸载并保留数据', '卸载并删除数据'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
      title: '卸载跑团助手',
      message: '确认卸载跑团助手？',
      detail: '程序文件、快捷方式和注册信息会被清除。\n\n“保留数据”不会删除本机团本、笔记、房间与日志；之后重新安装仍可继续使用。\n“删除数据”会同时删除所有 KP / PL / OB 本机数据，且无法恢复。\n\n本机数据目录：' + app.getPath('userData')
    });
    if (result.response === 0) return { ok: false, cancelled: true };
    const uninstaller = findUninstaller(app.getPath('exe'));
    const args = uninstallArguments(result.response === 2);
    await stopServer();
    spawn(uninstaller, args, { cwd: path.dirname(uninstaller), detached: true, stdio: 'ignore' }).unref();
    app.quit();
    return { ok: true };
  });
  ipcMain.handle('desktop:switch-role', (_event, next) => switchRole(next));
  ipcMain.handle('desktop:open-module', async () => {
    const result = await dialog.showOpenDialog(win, {
      title: '选择团本原文',
      properties: ['openFile'],
      filters: [
        { name: '团本（Word / PDF / 文本）', extensions: ['docx', 'pdf', 'txt', 'md', 'markdown'] },
        { name: '所有文件', extensions: ['*'] }
      ]
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const filePath = result.filePaths[0];
    moduleFiles.add(filePath);
    return filePath;
  });
  ipcMain.handle('desktop:read-module', async (_event, filePath) => {
    if (typeof filePath !== 'string' || !moduleFiles.has(filePath)) throw new Error('请先通过系统文件选择器重新选择该文件');
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile() || stat.size > 80 * 1024 * 1024) throw new Error('文件无效或超过 80 MB');
    const data = await fs.promises.readFile(filePath);
    return { name: path.basename(filePath), data: data.toString('base64') };
  });
  ipcMain.handle('desktop:open-help', async () => {
    const help = path.join(ROOT, '..', '..', 'resources', '联机使用说明.txt');
    const error = await shell.openPath(help);
    if (error) throw new Error(error);
  });
  ipcMain.handle('desktop:check-update', async () => {
    if (!app.isPackaged) return { ok: false, message: '开发模式不检查更新' };
    const result = await autoUpdater.checkForUpdates();
    return { ok: true, version: result && result.updateInfo && result.updateInfo.version };
  });
  ipcMain.handle('desktop:install-update', () => {
    if (!app.isPackaged) return { ok: false };
    autoUpdater.quitAndInstall();
    return { ok: true };
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) createWindow();
    else if (win.isMinimized()) win.restore();
    if (win) win.focus();
  });
  app.whenReady().then(() => {
    protocol.handle('app', async request => {
      const url = new URL(request.url);
      if (url.hostname !== 'coc') return new Response('Forbidden', { status: 403 });
      let name;
      try { name = decodeURIComponent(url.pathname.slice(1)); } catch (_) { return new Response('Bad request', { status: 400 }); }
      if (!/^[\w.-]+$/.test(name)) return new Response('Forbidden', { status: 403 });
      const file = path.join(RENDERER, name);
      if (!file.startsWith(RENDERER + path.sep)) return new Response('Forbidden', { status: 403 });
      try {
        const data = await fs.promises.readFile(file);
        const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon' };
        return new Response(data, { headers: { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' } });
      } catch (_) { return new Response('Not found', { status: 404 }); }
    });
    registerIpc();
    createWindow();
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-available', info => sendUpdate({ status: 'available', version: info.version }));
    autoUpdater.on('update-downloaded', info => sendUpdate({ status: 'downloaded', version: info.version }));
    autoUpdater.on('error', error => sendUpdate({ status: 'error', message: error.message }));
    if (app.isPackaged) autoUpdater.checkForUpdates().catch(() => {});
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('activate', () => { if (!win) createWindow(); });
  app.on('before-quit', event => {
    if (!server || stopping) return;
    event.preventDefault();
    stopping = true;
    stopServer().finally(() => app.quit());
  });
}
