const { app, BrowserWindow, ipcMain, dialog, shell, utilityProcess, protocol } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { findUninstaller, uninstallArguments } = require('./uninstall');
const { isNewerVersion, evaluateUpdateResult, resolveHelpFilePath } = require('./desktop-helpers');
const { readManifest, discoverPluginDirs } = require('../server/plugin-host');

const ROOT = __dirname;
const RENDERER = path.join(ROOT, '..', 'renderer');
const RENDERER_UNPACKED = app.isPackaged ? RENDERER.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1') : RENDERER;
const SERVER_ASAR = path.join(ROOT, '..', 'server', 'server.js');
const SERVER = app.isPackaged ? SERVER_ASAR.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1') : SERVER_ASAR;
const ICON = process.platform === 'darwin'
  ? path.join(RENDERER, 'app-icon.png')
  : path.join(ROOT, '..', '..', 'resources', 'coc-tool.ico');
const ROLES = new Set(['kp', 'pl', 'ob']);
const moduleFiles = new Set();
const DEFAULT_PORT = 7788;
let serverPort = DEFAULT_PORT;
let win = null;
let helpWin = null;
let role = 'kp';
let server = null;
let serverStarting = null;
let stopping = false;
let tunnelProc = null;
let tunnelState = { running: false, provider: '', url: '', startedAt: 0, error: '' };
let pendingUpdateVersion = '';
let updateDownloading = false;
let updateDownloadedVersion = '';

app.setName('跑团助手');
if (process.platform === 'win32') app.setAppUserModelId('com.mortaltwo.coc-assistant');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

function dataDir() {
  return path.join(app.getPath('userData'), 'server');
}

function pluginsDir() {
  return path.join(app.getPath('userData'), 'plugins');
}

function pluginsConfigFile() {
  return path.join(app.getPath('userData'), 'plugins.json');
}

function pluginsDataDir() {
  return path.join(app.getPath('userData'), 'plugins-data');
}

function readPluginsConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(pluginsConfigFile(), 'utf8'));
    return { paths: Array.isArray(raw && raw.paths) ? raw.paths.filter(p => typeof p === 'string') : [] };
  } catch (_) {
    return { paths: [] };
  }
}

function savePluginsConfig(cfg) {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(pluginsConfigFile(), JSON.stringify({ paths: cfg.paths || [] }, null, 2), 'utf8');
}

function listInstalledPlugins() {
  const dirs = discoverPluginDirs({ pluginsDir: pluginsDir(), pluginsConfigFile: pluginsConfigFile() });
  const out = [];
  for (const d of dirs) {
    try {
      const m = readManifest(d);
      if (m) out.push(m);
    } catch (_) {}
  }
  return out;
}

function allowedModulesFile() {
  return path.join(app.getPath('userData'), 'allowed-modules.json');
}

function loadAllowedModules() {
  try {
    const raw = fs.readFileSync(allowedModulesFile(), 'utf8');
    const list = JSON.parse(raw);
    if (Array.isArray(list)) {
      list.forEach(p => { if (typeof p === 'string' && p.length > 0 && p.length < 1024) moduleFiles.add(p); });
    }
  } catch (_) { /* first run or missing */ }
}

function saveAllowedModules() {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    const list = Array.from(moduleFiles).slice(-100);
    fs.writeFileSync(allowedModulesFile(), JSON.stringify(list, null, 2), 'utf8');
  } catch (_) {}
}

function mediaRoot() {
  return path.join(app.getPath('userData'), 'media');
}

function safeSegment(seg, fallback) {
  const s = String(seg || '').trim();
  if (!s) return fallback || '';
  if (!/^[a-zA-Z0-9._\-\u4e00-\u9fa5]{1,80}$/.test(s)) return null;
  if (s === '.' || s === '..') return null;
  return s;
}

function mediaFilePath(roleSeg, bucketSeg, idSeg) {
  const r = ROLES.has(roleSeg) ? roleSeg : null;
  const b = safeSegment(bucketSeg, '_global');
  const id = safeSegment(idSeg);
  if (!r || !b || !id) throw new Error('无效的媒体标识');
  const base = path.resolve(mediaRoot());
  const full = path.resolve(base, r, b, id + '.dat');
  if (!full.startsWith(base + path.sep)) throw new Error('越界媒体路径');
  return full;
}

function mediaBucketDir(roleSeg, bucketSeg) {
  const r = ROLES.has(roleSeg) ? roleSeg : null;
  const b = safeSegment(bucketSeg, '_global');
  if (!r || !b) throw new Error('无效的媒体桶标识');
  const base = path.resolve(mediaRoot());
  const full = path.resolve(base, r, b);
  if (!full.startsWith(base + path.sep)) throw new Error('越界媒体目录');
  return full;
}

function listNetworkAddresses(port) {
  const nets = os.networkInterfaces() || {};
  const list = [];
  let ipv6Added = 0;
  Object.keys(nets).forEach(name => {
    (nets[name] || []).forEach(info => {
      if (!info || info.internal) return;
      if (info.family === 'IPv4') {
        const ip = info.address;
        let kind = '局域网';
        let rank = 2;
        if (/^26\./.test(ip) || /radmin/i.test(name)) { kind = 'Radmin VPN'; rank = 0; }
        else if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip) || /tailscale/i.test(name)) { kind = 'Tailscale'; rank = 0; }
        else if (/zerotier/i.test(name)) { kind = 'ZeroTier'; rank = 0; }
        else if (/^192\.168\./.test(ip)) { kind = '局域网 (Wi-Fi/有线)'; rank = 1; }
        else if (/^10\./.test(ip)) { kind = '内网 (10.x)'; rank = 1; }
        else if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) { kind = '内网 (172.x)'; rank = 2; }
        list.push({ ip, iface: name, kind, rank, family: 'IPv4', url: `http://${ip}:${port}` });
      } else if (info.family === 'IPv6') {
        const ip = String(info.address || '').split('%')[0];
        // Global unicast IPv6 (2000::/3), exclude link-local fe80:: and private fc/fd
        if (/^[23][0-9a-f]{3}:/i.test(ip) && ipv6Added < 2) {
          ipv6Added += 1;
          list.push({ ip, iface: name, kind: '公网 IPv6', rank: 3, family: 'IPv6', url: `http://[${ip}]:${port}` });
        }
      }
    });
  });
  list.sort((a, b) => a.rank - b.rank || a.ip.localeCompare(b.ip));
  return list;
}

function sendTunnelState() {
  if (win && !win.isDestroyed()) {
    win.webContents.send('desktop:tunnel', { ...tunnelState });
  }
}

function stopTunnel() {
  if (tunnelProc) {
    const p = tunnelProc;
    tunnelProc = null;
    try { p.kill(); } catch (_) {}
  }
  if (tunnelState.running || tunnelState.url) {
    tunnelState = { running: false, provider: '', url: '', startedAt: 0, error: '' };
    sendTunnelState();
  }
  return { ok: true, ...tunnelState };
}

function startTunnel(provider) {
  const mode = (provider === 'pinggy' || provider === 'cloudflare') ? provider : 'localhostrun';
  stopTunnel();
  if (!server) {
    return Promise.resolve({ ok: false, error: '内置同步服务器尚未运行，请稍后再试' });
  }
  const nullFile = process.platform === 'win32' ? 'NUL' : '/dev/null';
  let cmd = 'ssh';
  let args = [];
  let urlRe = /https:\/\/[a-z0-9.-]+\.(?:lhr\.life|localhost\.run)/i;
  if (mode === 'localhostrun') {
    cmd = 'ssh';
    args = [
      '-o', 'StrictHostKeyChecking=no',
      '-o', 'UserKnownHostsFile=' + nullFile,
      '-o', 'ServerAliveInterval=30',
      '-o', 'ExitOnForwardFailure=yes',
      '-o', 'ConnectTimeout=12',
      '-R', `80:127.0.0.1:${serverPort}`,
      'nokey@localhost.run'
    ];
    urlRe = /https:\/\/[a-z0-9.-]+\.(?:lhr\.life|localhost\.run)/i;
  } else if (mode === 'pinggy') {
    cmd = 'ssh';
    args = [
      '-p', '443',
      '-o', 'StrictHostKeyChecking=no',
      '-o', 'UserKnownHostsFile=' + nullFile,
      '-o', 'ServerAliveInterval=30',
      '-o', 'ExitOnForwardFailure=yes',
      '-o', 'ConnectTimeout=12',
      '-R', `0:127.0.0.1:${serverPort}`,
      'a.pinggy.io'
    ];
    urlRe = /https:\/\/[a-z0-9.-]+\.pinggy\.link/i;
  } else {
    cmd = 'cloudflared';
    args = ['tunnel', '--url', `http://127.0.0.1:${serverPort}`, '--no-autoupdate'];
    urlRe = /https:\/\/[a-z0-9.-]+\.trycloudflare\.com/i;
  }

  return new Promise(resolve => {
    let settled = false;
    let buf = '';
    let child;
    try {
      child = spawn(cmd, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      const msg = mode === 'cloudflare'
        ? '本机未安装 cloudflared（可切换为免安装的 localhost.run / Pinggy）'
        : ('无法启动系统 ssh：' + (err.message || err));
      tunnelState = { running: false, provider: mode, url: '', startedAt: 0, error: msg };
      sendTunnelState();
      resolve({ ok: false, error: msg });
      return;
    }

    tunnelProc = child;
    const finish = res => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(res);
    };

    const timer = setTimeout(() => {
      if (tunnelProc === child) stopTunnel();
      const msg = '连接公网隧道超时（可能是当前网络限制海外连接，可换另一条隧道线路或继续使用局域网）';
      tunnelState = { running: false, provider: mode, url: '', startedAt: 0, error: msg };
      sendTunnelState();
      finish({ ok: false, error: msg });
    }, 20000);

    const onChunk = chunk => {
      const txt = String(chunk || '');
      buf = (buf + txt).slice(-8000);
      const m = urlRe.exec(buf);
      if (m && !settled) {
        tunnelState = { running: true, provider: mode, url: m[0], startedAt: Date.now(), error: '' };
        sendTunnelState();
        finish({ ok: true, ...tunnelState });
      }
    };
    child.stdout.on('data', onChunk);
    child.stderr.on('data', onChunk);
    child.on('error', err => {
      if (tunnelProc === child) tunnelProc = null;
      const notFound = err && err.code === 'ENOENT';
      const msg = notFound
        ? (mode === 'cloudflare'
          ? '本机未检测到 cloudflared，请切换「localhost.run」或「Pinggy」（使用系统自带 ssh，免安装）'
          : '系统未检测到自带 ssh 命令，请在 Windows「可选功能」中开启 OpenSSH 客户端')
        : ('隧道启动失败：' + (err.message || err));
      tunnelState = { running: false, provider: mode, url: '', startedAt: 0, error: msg };
      sendTunnelState();
      finish({ ok: false, error: msg });
    });
    child.on('exit', code => {
      const wasRunning = tunnelState.running && tunnelProc === child;
      if (tunnelProc === child) tunnelProc = null;
      if (!settled) {
        const msg = '公网隧道提前退出（code ' + code + '），可能是当前网络受限或服务繁忙，可切换另一线路重试';
        tunnelState = { running: false, provider: mode, url: '', startedAt: 0, error: msg };
        sendTunnelState();
        finish({ ok: false, error: msg });
      } else if (wasRunning) {
        tunnelState = { running: false, provider: mode, url: '', startedAt: 0, error: '公网隧道已断开（免费隧道限时或网络波动），点击「开启公网链接」可立即重新生成' };
        sendTunnelState();
      }
    });
  });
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

async function startServer(customPort) {
  const wantPort = Number.isInteger(customPort) && customPort >= 1024 && customPort <= 65535 ? customPort : serverPort;
  if (server && wantPort === serverPort) return { ok: true, port: serverPort };
  if (server && wantPort !== serverPort) await stopServer();
  if (serverStarting) return serverStarting;
  serverPort = wantPort;
  serverStarting = new Promise(resolve => {
    fs.mkdirSync(dataDir(), { recursive: true });
    const child = utilityProcess.fork(SERVER, [], {
      serviceName: 'COC sync server',
      cwd: path.dirname(SERVER),
      env: {
        ...process.env,
        PORT: String(serverPort),
        COC_HOST_VERSION: app.getVersion(),
        COC_MANAGED: '1',
        COC_WEB_ROOT: RENDERER_UNPACKED,
        COC_STORE: path.join(dataDir(), 'coc_rooms.json'),
        COC_PROFILES: path.join(dataDir(), 'coc_profiles.json'),
        COC_LOG: path.join(dataDir(), 'server.log'),
        COC_PLUGINS_DIR: pluginsDir(),
        COC_PLUGINS_CONFIG: pluginsConfigFile(),
        COC_PLUGINS_DATA_DIR: pluginsDataDir()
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
      if (String(chunk).includes('同步服务器已启动')) finish({ ok: true, port: serverPort });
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
    const result = await startServer(serverPort);
    if (!result.ok && win) {
      dialog.showErrorBox('同步服务器启动失败', result.error + '\n\n仍可进入守密人端使用单机功能，或在「联机」页更换端口重启服务器。');
    }
  }
  if (win) win.loadURL(pageUrl('console.html'));
}

function openHelpWindow() {
  if (helpWin && !helpWin.isDestroyed()) {
    if (helpWin.isMinimized()) helpWin.restore();
    helpWin.focus();
    return;
  }
  helpWin = new BrowserWindow({
    width: 980,
    height: 720,
    minWidth: 720,
    minHeight: 500,
    title: '跑团助手 · 完整使用说明',
    icon: ICON,
    backgroundColor: '#0d0b10',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(ROOT, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  helpWin.on('closed', () => { helpWin = null; });
  helpWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  helpWin.loadURL('app://coc/help.html');
}

function registerIpc() {
  ipcMain.on('desktop:role', event => { event.returnValue = role; });
  ipcMain.on('desktop:version', event => { event.returnValue = app.getVersion(); });
  ipcMain.on('desktop:packaged', event => { event.returnValue = app.isPackaged; });

  ipcMain.handle('desktop:uninstall', async () => {
    if (!app.isPackaged) return { ok: false, message: '开发模式不提供卸载入口' };
    if (process.platform !== 'win32') {
      await dialog.showMessageBox(win, {
        type: 'info',
        title: '卸载跑团助手',
        message: '在 macOS 上卸载跑团助手',
        detail: '请退出应用后，在「应用程序」文件夹中将「跑团助手」移到废纸篓即可。\n\n如需清理本机数据，可前往目录：\n' + app.getPath('userData')
      });
      return { ok: false, cancelled: true };
    }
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

  ipcMain.handle('desktop:net-info', () => ({
    port: serverPort,
    running: !!server,
    addresses: listNetworkAddresses(serverPort),
    tunnel: { ...tunnelState }
  }));

  ipcMain.handle('desktop:tunnel-start', async (_event, provider) => startTunnel(provider));
  ipcMain.handle('desktop:tunnel-stop', () => stopTunnel());
  ipcMain.handle('desktop:tunnel-status', () => ({ ...tunnelState }));

  ipcMain.handle('desktop:restart-server', async (_event, nextPort) => {
    const p = parseInt(nextPort, 10);
    if (!Number.isInteger(p) || p < 1024 || p > 65535) {
      return { ok: false, error: '端口需在 1024 ~ 65535 之间' };
    }
    stopTunnel();
    await stopServer();
    const res = await startServer(p);
    return { ...res, port: serverPort, addresses: listNetworkAddresses(serverPort), tunnel: { ...tunnelState } };
  });

  ipcMain.handle('desktop:open-data-dir', async () => {
    const dir = app.getPath('userData');
    fs.mkdirSync(dir, { recursive: true });
    const error = await shell.openPath(dir);
    if (error) throw new Error(error);
    return { ok: true, dir };
  });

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
    saveAllowedModules();
    return filePath;
  });

  ipcMain.handle('desktop:read-module', async (_event, filePath) => {
    if (typeof filePath !== 'string' || !moduleFiles.has(filePath)) throw new Error('请先通过系统文件选择器重新选择该文件');
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile() || stat.size > 80 * 1024 * 1024) throw new Error('文件无效或超过 80 MB');
    const data = await fs.promises.readFile(filePath);
    return { name: path.basename(filePath), data: data.toString('base64') };
  });

  ipcMain.handle('desktop:open-audio', async () => {
    const result = await dialog.showOpenDialog(win, {
      title: '选择氛围音效或背景音乐',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: '音频文件（MP3 / WAV / OGG / M4A）', extensions: ['mp3', 'wav', 'ogg', 'm4a', 'webm', 'flac'] }
      ]
    });
    if (result.canceled || !result.filePaths.length) return [];
    const mimeMap = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.webm': 'audio/webm', '.flac': 'audio/flac' };
    const out = [];
    for (const filePath of result.filePaths.slice(0, 12)) {
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile() || stat.size > 25 * 1024 * 1024) continue;
      const data = await fs.promises.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      out.push({
        name: path.basename(filePath),
        mime: mimeMap[ext] || 'audio/mpeg',
        size: stat.size,
        data: data.toString('base64')
      });
    }
    return out;
  });

  /* Scoped desktop media storage: lifts the 5 MB localStorage cap for images */
  ipcMain.handle('desktop:media-save', async (_event, roleSeg, bucketSeg, idSeg, dataUrl) => {
    if (typeof dataUrl !== 'string' || dataUrl.length > 25 * 1024 * 1024) throw new Error('媒体数据无效或过大');
    const full = mediaFilePath(roleSeg, bucketSeg, idSeg);
    await fs.promises.mkdir(path.dirname(full), { recursive: true });
    await fs.promises.writeFile(full, dataUrl, 'utf8');
    return { ok: true, bytes: Buffer.byteLength(dataUrl, 'utf8') };
  });

  ipcMain.handle('desktop:media-load', async (_event, roleSeg, bucketSeg, idSeg) => {
    const full = mediaFilePath(roleSeg, bucketSeg, idSeg);
    try {
      return await fs.promises.readFile(full, 'utf8');
    } catch (_) {
      return '';
    }
  });

  ipcMain.handle('desktop:media-load-bucket', async (_event, roleSeg, bucketSeg) => {
    const dir = mediaBucketDir(roleSeg, bucketSeg);
    const out = {};
    try {
      const names = await fs.promises.readdir(dir);
      for (const n of names) {
        if (!n.endsWith('.dat')) continue;
        const id = n.slice(0, -4);
        out[id] = await fs.promises.readFile(path.join(dir, n), 'utf8');
      }
    } catch (_) {}
    return out;
  });

  ipcMain.handle('desktop:media-delete', async (_event, roleSeg, bucketSeg, idSeg) => {
    const full = mediaFilePath(roleSeg, bucketSeg, idSeg);
    try { await fs.promises.unlink(full); } catch (_) {}
    return { ok: true };
  });

  ipcMain.handle('desktop:media-purge', async (_event, roleSeg, bucketSeg) => {
    const dir = mediaBucketDir(roleSeg, bucketSeg);
    try { await fs.promises.rm(dir, { recursive: true, force: true }); } catch (_) {}
    return { ok: true };
  });

  ipcMain.handle('desktop:plugins-list', () => ({
    ok: true,
    plugins: listInstalledPlugins()
  }));

  ipcMain.handle('desktop:plugins-add', async () => {
    const res = await dialog.showOpenDialog(win, {
      title: '选择跑团助手插件目录（需包含 plugin.json）',
      properties: ['openDirectory']
    });
    if (res.canceled || !res.filePaths[0]) return { ok: false, cancelled: true };
    const dir = path.resolve(res.filePaths[0]);
    let manifest;
    try {
      manifest = readManifest(dir);
    } catch (e) {
      return { ok: false, error: '插件清单 plugin.json 解析失败：' + e.message };
    }
    if (!manifest) {
      return { ok: false, error: '该目录不是有效的跑团助手插件（缺少 plugin.json 或 requiresHost 不是 LAN-coc-tool）' };
    }
    const cfg = readPluginsConfig();
    if (!cfg.paths.includes(dir)) cfg.paths.push(dir);
    savePluginsConfig(cfg);
    if (server) {
      await stopServer();
      await startServer(serverPort);
    }
    return { ok: true, plugin: manifest, plugins: listInstalledPlugins() };
  });

  ipcMain.handle('desktop:plugins-remove', async (_event, pluginId) => {
    const id = String(pluginId || '').trim();
    const cfg = readPluginsConfig();
    cfg.paths = cfg.paths.filter(p => {
      try {
        const m = readManifest(p);
        return !m || m.id !== id;
      } catch (_) { return true; }
    });
    savePluginsConfig(cfg);
    if (server) {
      await stopServer();
      await startServer(serverPort);
    }
    return { ok: true, plugins: listInstalledPlugins() };
  });

  ipcMain.handle('desktop:plugins-open', async (_event, pluginId) => {
    const id = String(pluginId || '').trim();
    const found = listInstalledPlugins().find(p => p.id === id);
    if (!found) return { ok: false, error: '未找到已安装的插件：' + id };
    if (!server) {
      const started = await startServer(serverPort);
      if (!started.ok) return { ok: false, error: started.error || '宿主同步服务器未能启动' };
    }
    const url = `http://127.0.0.1:${serverPort}${found.mountPath}/`;
    await shell.openExternal(url);
    return { ok: true, url };
  });

  ipcMain.handle('desktop:open-help', async () => {
    openHelpWindow();
    return { ok: true };
  });

  ipcMain.handle('desktop:read-help', async () => {
    const help = resolveHelpFilePath({
      isPackaged: app.isPackaged,
      resourcesPath: process.resourcesPath,
      rootDir: ROOT,
      userDataDir: app.getPath('userData')
    });
    const content = fs.readFileSync(help, 'utf8');
    return { ok: true, content, version: app.getVersion() };
  });

  ipcMain.handle('desktop:open-help-external', async () => {
    const help = resolveHelpFilePath({
      isPackaged: app.isPackaged,
      resourcesPath: process.resourcesPath,
      rootDir: ROOT,
      userDataDir: app.getPath('userData')
    });
    const error = await shell.openPath(help);
    if (error) throw new Error(error);
    return { ok: true };
  });

  ipcMain.handle('desktop:open-map-studio', async () => {
    if (role !== 'kp') return { ok: false, error: '仅守密人 KP 端可打开制图工坊' };
    const studioIndex = path.join(RENDERER_UNPACKED, 'map-studio', 'index.html');
    if (!fs.existsSync(studioIndex)) {
      return { ok: false, error: '未检测到内置制图工坊资源（map-studio）' };
    }
    if (!server) {
      const started = await startServer(serverPort);
      if (!started.ok) return { ok: false, error: started.error || '内置同步服务器未能启动' };
    }
    const url = `http://127.0.0.1:${serverPort}/map-studio/`;
    await shell.openExternal(url);
    return { ok: true, url };
  });

  const PORTRAIT_SITE_HOSTS = new Set([
    'www.neka.cc', 'neka.cc',
    'picrew.me', 'www.picrew.me',
    'charat.me', 'www.charat.me',
    'jimeng.jianying.com',
    'tongyi.aliyun.com',
    'www.liblib.art', 'liblib.art',
    'www.bing.com', 'bing.com'
  ]);
  ipcMain.handle('desktop:open-portrait-site', async (_event, rawUrl) => {
    try {
      const parsed = new URL(String(rawUrl || ''));
      if (parsed.protocol !== 'https:' || !PORTRAIT_SITE_HOSTS.has(parsed.hostname.toLowerCase())) {
        return { ok: false, error: '仅允许打开内置的免费捏脸 / AI 立绘站点' };
      }
      await shell.openExternal(parsed.toString());
      return { ok: true, url: parsed.toString() };
    } catch (e) {
      return { ok: false, error: '链接无效' };
    }
  });

  ipcMain.handle('desktop:check-update', async () => {
    if (!app.isPackaged) return { ok: false, message: '开发模式不检查更新' };
    const result = await autoUpdater.checkForUpdates();
    const evaluated = evaluateUpdateResult(result, app.getVersion());
    pendingUpdateVersion = evaluated.available ? evaluated.version : '';
    return evaluated;
  });

  ipcMain.handle('desktop:download-update', async () => {
    if (!app.isPackaged) return { ok: false, message: '开发模式不下载更新' };
    if (updateDownloadedVersion) {
      sendUpdate({ status: 'downloaded', version: updateDownloadedVersion });
      return { ok: true, status: 'downloaded', version: updateDownloadedVersion };
    }
    if (updateDownloading) {
      return { ok: true, status: 'downloading', version: pendingUpdateVersion };
    }
    updateDownloading = true;
    sendUpdate({ status: 'downloading', version: pendingUpdateVersion, percent: 0 });
    try {
      await autoUpdater.downloadUpdate();
      return { ok: true, status: 'downloaded', version: updateDownloadedVersion || pendingUpdateVersion };
    } catch (e) {
      updateDownloading = false;
      const msg = e && e.message ? e.message : String(e);
      sendUpdate({ status: 'error', message: msg });
      return { ok: false, message: msg };
    }
  });

  ipcMain.handle('desktop:install-update', () => {
    if (!app.isPackaged) return { ok: false };
    autoUpdater.quitAndInstall(false, true);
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
    loadAllowedModules();
    protocol.handle('app', async request => {
      const url = new URL(request.url);
      if (url.hostname !== 'coc') return new Response('Forbidden', { status: 403 });
      let rel;
      try { rel = decodeURIComponent(url.pathname.slice(1)); } catch (_) { return new Response('Bad request', { status: 400 }); }
      if (!rel || !/^[\w./-]+$/.test(rel) || rel.includes('..') || rel.startsWith('/')) {
        return new Response('Forbidden', { status: 403 });
      }
      const rootResolved = path.resolve(RENDERER);
      const file = path.resolve(rootResolved, rel);
      if (!file.startsWith(rootResolved + path.sep)) return new Response('Forbidden', { status: 403 });
      try {
        const data = await fs.promises.readFile(file);
        const types = {
          '.html': 'text/html; charset=utf-8',
          '.js': 'text/javascript; charset=utf-8',
          '.css': 'text/css; charset=utf-8',
          '.png': 'image/png',
          '.ico': 'image/x-icon',
          '.svg': 'image/svg+xml'
        };
        return new Response(data, { headers: { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' } });
      } catch (_) { return new Response('Not found', { status: 404 }); }
    });
    registerIpc();
    createWindow();
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.on('update-available', info => {
      if (info && isNewerVersion(info.version, app.getVersion())) {
        pendingUpdateVersion = String(info.version).trim();
        sendUpdate({ status: 'available', version: pendingUpdateVersion, currentVersion: app.getVersion() });
      }
    });
    autoUpdater.on('download-progress', progress => {
      sendUpdate({
        status: 'downloading',
        version: pendingUpdateVersion,
        percent: Math.max(0, Math.min(100, Math.round(Number(progress && progress.percent) || 0))),
        transferred: Number(progress && progress.transferred) || 0,
        total: Number(progress && progress.total) || 0
      });
    });
    autoUpdater.on('update-downloaded', info => {
      updateDownloading = false;
      if (info && isNewerVersion(info.version, app.getVersion())) {
        updateDownloadedVersion = String(info.version).trim();
        autoUpdater.autoInstallOnAppQuit = true;
        sendUpdate({ status: 'downloaded', version: updateDownloadedVersion });
      }
    });
    autoUpdater.on('error', error => {
      updateDownloading = false;
      sendUpdate({ status: 'error', message: error && error.message ? error.message : String(error) });
    });
    if (app.isPackaged) autoUpdater.checkForUpdates().catch(() => {});
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('activate', () => { if (!win) createWindow(); });
  app.on('before-quit', event => {
    stopTunnel();
    if (!server || stopping) return;
    event.preventDefault();
    stopping = true;
    stopServer().finally(() => app.quit());
  });
}
