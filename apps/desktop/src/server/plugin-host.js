// Generic Plugin Host for LAN-coc-tool (跑团助手)
// Mounts external plugins (declared via plugin.json with requiresHost === 'LAN-coc-tool')
// directly onto the embedded sync server so plugins share the host's port, LAN/Radmin network,
// userData storage, and live room state — and never need to run standalone.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { pathToFileURL } = require('url');

function listLanAddresses(port) {
  const nets = os.networkInterfaces() || {};
  const list = [];
  Object.keys(nets).forEach(name => {
    (nets[name] || []).forEach(info => {
      if (!info || info.family !== 'IPv4' || info.internal) return;
      const ip = info.address;
      const tag = /^26\.|radmin|zerotier|tailscale|wireguard/i.test(name + ' ' + ip) ? '虚拟局域网' : '局域网';
      list.push({ iface: name, ip, tag, url: `http://${ip}:${port}` });
    });
  });
  return list;
}

function readManifest(dir) {
  const manifestPath = path.join(dir, 'plugin.json');
  if (!fs.existsSync(manifestPath)) return null;
  const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  if (!/^[a-z0-9][a-z0-9_-]{1,40}$/.test(id)) return null;
  if (raw.requiresHost !== 'LAN-coc-tool') return null;
  const entry = String(raw.entry || 'src/plugin.js').trim();
  const entryAbs = path.resolve(dir, entry);
  if (!entryAbs.startsWith(path.resolve(dir) + path.sep) || !fs.existsSync(entryAbs)) return null;
  return {
    id,
    name: String(raw.name || id).slice(0, 80),
    version: String(raw.version || '0.1.0').slice(0, 24),
    description: String(raw.description || '').slice(0, 200),
    requiresHost: raw.requiresHost,
    minHostVersion: String(raw.minHostVersion || '1.2.0'),
    roles: Array.isArray(raw.roles) ? raw.roles : ['kp', 'pl', 'ob'],
    mountPath: `/plugins/${id}`,
    dir: path.resolve(dir),
    entryAbs
  };
}

function discoverPluginDirs({ pluginsDir, pluginsConfigFile, extraDirs = [] }) {
  const seen = new Set();
  const dirs = [];
  const add = p => {
    if (!p || typeof p !== 'string') return;
    const abs = path.resolve(p);
    if (seen.has(abs)) return;
    if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
      seen.add(abs);
      dirs.push(abs);
    }
  };

  // 1. Explicitly registered plugin paths in plugins.json
  if (pluginsConfigFile && fs.existsSync(pluginsConfigFile)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(pluginsConfigFile, 'utf8'));
      if (Array.isArray(cfg && cfg.paths)) cfg.paths.forEach(add);
    } catch (_) {}
  }

  // 2. Installed sub-folders inside userData/plugins/
  if (pluginsDir && fs.existsSync(pluginsDir)) {
    try {
      fs.readdirSync(pluginsDir).forEach(name => add(path.join(pluginsDir, name)));
    } catch (_) {}
  }

  // 3. Explicit extra dirs (e.g., env COC_EXTRA_PLUGINS or tests)
  extraDirs.forEach(add);
  return dirs;
}

function createPluginHost({ httpServer, getPort, hostVersion = '1.6.0', pluginsDir, pluginsConfigFile, pluginsDataDir, extraDirs = [], getHostRooms, getHostRoomSnapshot, getHostMedia, isLocalReq, log = console.log }) {
  const mounted = new Map(); // id -> { manifest, httpHandler, wsHandler, dispose }
  const isKpOnlyPlugin = manifest => Array.isArray(manifest && manifest.roles) && manifest.roles.length > 0 && manifest.roles.every(r => r === 'kp');

  async function mountDirectory(dir) {
    let manifest;
    try {
      manifest = readManifest(dir);
    } catch (err) {
      log(`[plugin-host] 读取插件清单失败 (${dir}): ${err.message}`);
      return null;
    }
    if (!manifest) return null;
    if (mounted.has(manifest.id)) return mounted.get(manifest.id).manifest;

    const pluginDataDir = path.join(pluginsDataDir || path.join(dir, '.host-data'), manifest.id);
    fs.mkdirSync(pluginDataDir, { recursive: true });

    let httpHandler = null;
    let wsHandler = null;
    let dispose = null;

    const hostApi = Object.freeze({
      hostId: 'LAN-coc-tool',
      hostName: '跑团助手',
      hostVersion,
      pluginId: manifest.id,
      mountPath: manifest.mountPath,
      dataDir: pluginDataDir,
      getPort: () => (typeof getPort === 'function' ? getPort() : 7788),
      getLanAddresses: () => listLanAddresses(typeof getPort === 'function' ? getPort() : 7788),
      getHostRooms: () => (typeof getHostRooms === 'function' ? getHostRooms() : []),
      getHostRoomSnapshot: roomName => (typeof getHostRoomSnapshot === 'function' ? getHostRoomSnapshot(roomName) : null),
      getHostMedia: imgId => (typeof getHostMedia === 'function' ? getHostMedia(imgId) : ''),
      registerHttpHandler(fn) {
        if (typeof fn !== 'function') throw new Error('registerHttpHandler requires a function');
        httpHandler = fn;
      },
      registerWsUpgradeHandler(fn) {
        if (typeof fn !== 'function') throw new Error('registerWsUpgradeHandler requires a function');
        wsHandler = fn;
      },
      onDispose(fn) {
        if (typeof fn === 'function') dispose = fn;
      },
      log: msg => log(`[plugin:${manifest.id}] ${msg}`)
    });

    try {
      const modUrl = pathToFileURL(manifest.entryAbs).href;
      const mod = await import(modUrl);
      const mountFn = mod.mountPlugin || (mod.default && mod.default.mountPlugin) || mod.default;
      if (typeof mountFn !== 'function') {
        throw new Error('插件入口未导出 mountPlugin(hostApi)');
      }
      await mountFn(hostApi);
      mounted.set(manifest.id, { manifest, httpHandler, wsHandler, dispose });
      log(`[plugin-host] 已挂载插件 ${manifest.name} (${manifest.id}) -> ${manifest.mountPath}/`);
      return manifest;
    } catch (err) {
      log(`[plugin-host] 挂载插件失败 (${manifest.id}): ${err.message}`);
      return null;
    }
  }

  async function loadAll() {
    const dirs = discoverPluginDirs({ pluginsDir, pluginsConfigFile, extraDirs });
    const loaded = [];
    for (const d of dirs) {
      const m = await mountDirectory(d);
      if (m) loaded.push(m);
    }
    return loaded;
  }

  function listPlugins() {
    return Array.from(mounted.values()).map(({ manifest }) => ({
      id: manifest.id,
      name: manifest.name,
      version: manifest.version,
      description: manifest.description,
      mountPath: manifest.mountPath,
      url: `${manifest.mountPath}/`,
      roles: manifest.roles
    }));
  }

  function handleHttp(req, res, urlObj) {
    const pathname = urlObj.pathname;
    if (pathname === '/plugins' && req.method === 'GET') {
      const body = JSON.stringify({ ok: true, host: 'LAN-coc-tool', hostVersion, plugins: listPlugins() });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store'
      });
      res.end(body);
      return true;
    }

    const m = /^\/plugins\/([a-z0-9][a-z0-9_-]{1,40})(\/.*)?$/.exec(pathname);
    if (!m) return false;
    const id = m[1];
    const subPath = m[2] || '';
    const entry = mounted.get(id);
    if (!entry || !entry.httpHandler) return false;

    if (isKpOnlyPlugin(entry.manifest) && typeof isLocalReq === 'function' && !isLocalReq(req)) {
      res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'KP-only plugin is local only' }));
      return true;
    }

    if (!subPath) {
      res.writeHead(302, { Location: `/plugins/${id}/` });
      res.end();
      return true;
    }

    Promise.resolve(entry.httpHandler(req, res, { urlObj, subPath })).catch(err => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: err.message || 'plugin error' }));
      }
    });
    return true;
  }

  if (httpServer) {
    httpServer.on('upgrade', (req, socket, head) => {
      let urlObj;
      try { urlObj = new URL(req.url || '/', 'http://127.0.0.1'); } catch (_) { socket.destroy(); return; }
      const m = /^\/plugins\/([a-z0-9][a-z0-9_-]{1,40})(\/.*)?$/.exec(urlObj.pathname);
      if (!m) {
        socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
        socket.destroy();
        return;
      }
      const entry = mounted.get(m[1]);
      if (!entry || !entry.wsHandler) {
        socket.write('HTTP/1.1 404 Plugin WebSocket Not Found\r\n\r\n');
        socket.destroy();
        return;
      }
      if (isKpOnlyPlugin(entry.manifest) && typeof isLocalReq === 'function' && !isLocalReq(req)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      entry.wsHandler(req, socket, head, { urlObj, subPath: m[2] || '/' });
    });
  }

  async function disposeAll() {
    for (const entry of mounted.values()) {
      if (entry.dispose) {
        try { await entry.dispose(); } catch (_) {}
      }
    }
    mounted.clear();
  }

  return { loadAll, mountDirectory, listPlugins, handleHttp, disposeAll };
}

module.exports = {
  readManifest,
  discoverPluginDirs,
  createPluginHost
};
