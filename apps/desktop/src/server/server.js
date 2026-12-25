// COC online sync server - zero third-party dependency (Node core only).
// Features:
// - Room partitioning with optional password & session token auth
// - SSE real-time push (/stream) with automatic fallback to HTTP polling (/poll)
// - Server-side whisper & per-player private view filtering (never leaks to OB or other PLs)
// - Ephemeral in-memory image & audio streaming (/audio) so media never bloats coc_rooms.json
// - Managed desktop lifecycle (COC_MANAGED=1 disables legacy browser heartbeat auto-kill)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 7788;
const STORE_FILE = process.env.COC_STORE || path.join(__dirname, 'coc_rooms.json');
const LOG_FILE = process.env.COC_LOG || path.join(__dirname, 'server.log');
const WEB_ROOT = process.env.COC_WEB_ROOT || path.join(__dirname, '..', 'renderer');
const MANAGED = process.env.COC_MANAGED === '1';
const MAX_EVENTS = 2000;
const IMG_EVENTS = 40;
const MAX_AUDIO_TRACKS = 32;
const MAX_AUDIO_BYTES = 26 * 1024 * 1024;
const SHUTDOWN_GRACE = 12000;
const ALIVE_SILENT = 300000;
let lastAlive = Date.now(), everAlive = false, shutdownTimer = null;

function log(msg) {
  const line = new Date().toLocaleString('zh-CN', { hour12: false }) + ' ' + msg;
  try { fs.appendFileSync(LOG_FILE, line + '\n'); } catch (e) { /* best-effort */ }
  console.log(line);
}

const db = { rooms: {} };
const roomStreams = new Map(); // roomName -> Set<{ res, id, role, token }>
const audioBank = new Map();   // audioId -> { room, mime, name, buf, ts }

try {
  const loaded = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
  if (loaded && loaded.rooms) db.rooms = loaded.rooms;
} catch (e) { /* first run */ }

function ensureRoom(name) {
  if (!db.rooms[name]) {
    db.rooms[name] = { seq: 0, events: [], roster: {}, snapshot: null, password: null, tokens: {} };
  }
  if (!db.rooms[name].tokens) db.rooms[name].tokens = {};
  return db.rooms[name];
}

function issueToken(r, id, role) {
  const token = crypto.randomBytes(16).toString('hex');
  r.tokens[token] = { id: id || '', role: role || '?', ts: Date.now() };
  const keys = Object.keys(r.tokens);
  if (keys.length > 128) {
    keys.sort((a, b) => (r.tokens[a].ts || 0) - (r.tokens[b].ts || 0));
    keys.slice(0, keys.length - 128).forEach(k => delete r.tokens[k]);
  }
  return token;
}

function authInfo(r, token, fallbackId, fallbackRole) {
  if (token && r.tokens && r.tokens[token]) {
    const info = r.tokens[token];
    info.ts = Date.now();
    return { ok: true, id: info.id || fallbackId || '', role: info.role || fallbackRole || '?' };
  }
  if (!r.password) {
    return { ok: true, id: fallbackId || '', role: fallbackRole || '?' };
  }
  return { ok: false };
}

/* Strip per-player private views and secrets so each client only receives what they are allowed to see */
function filterSnapshotFor(snap, viewerId, viewerRole) {
  if (!snap || typeof snap !== 'object') return snap;
  if (viewerRole === 'kp') return snap;
  const out = Object.assign({}, snap);
  if (out.view && typeof out.view === 'object') {
    const v = Object.assign({}, out.view);
    const privMap = v.privateViews;
    delete v.privateViews;
    if (viewerRole === 'pl' && viewerId && privMap && privMap[viewerId]) {
      const pv = privMap[viewerId];
      if (Array.isArray(pv.clues) && pv.clues.length) v.clues = (v.clues || []).concat(pv.clues);
      if (Array.isArray(pv.locations) && pv.locations.length) v.locations = (v.locations || []).concat(pv.locations);
    }
    if (Array.isArray(v.log)) {
      v.log = v.log.filter(function (e) {
        if (!e || !e.to) return true;
        if (viewerRole === 'ob') return false;
        return viewerId && (e.to === viewerId || e.by === viewerId);
      });
    }
    out.view = v;
  }
  return out;
}

function eventVisibleTo(ev, viewerId, viewerRole) {
  if (!ev) return false;
  if (ev.type === 'chat' && ev.payload && ev.payload.to) {
    if (viewerRole === 'kp') return true;
    if (viewerRole === 'ob') return false;
    return !!viewerId && (ev.payload.to === viewerId || ev.payload.from === viewerId || ev.from === viewerId);
  }
  if (ev.to) {
    if (viewerRole === 'kp') return true;
    if (viewerRole === 'ob') return false;
    return !!viewerId && (ev.to === viewerId || ev.from === viewerId);
  }
  return true;
}

function filterEventFor(ev, viewerId, viewerRole) {
  if (ev.type === 'snapshot') {
    return Object.assign({}, ev, { payload: filterSnapshotFor(ev.payload, viewerId, viewerRole) });
  }
  return ev;
}

function diskView() {
  const out = { rooms: {} };
  Object.keys(db.rooms).forEach(function (k) {
    const r = db.rooms[k];
    out.rooms[k] = Object.assign({}, r, {
      events: r.events.filter(function (e) { return e.type !== 'imgdata'; })
    });
  });
  return out;
}

function flush() {
  try { fs.writeFileSync(STORE_FILE, JSON.stringify(diskView())); } catch (e) { log('存档写入失败：' + e.message); }
}

let saveTimer = null;
function persist() {
  if (saveTimer) return;
  saveTimer = setTimeout(function () {
    saveTimer = null;
    try { fs.writeFileSync(STORE_FILE, JSON.stringify(diskView())); } catch (e) {}
  }, 300);
}

function ssePush(roomName, eventName, dataFn) {
  const set = roomStreams.get(roomName);
  if (!set || !set.size) return;
  for (const client of Array.from(set)) {
    try {
      const payload = typeof dataFn === 'function' ? dataFn(client) : dataFn;
      if (payload === null || payload === undefined) continue;
      client.res.write('event: ' + eventName + '\ndata: ' + JSON.stringify(payload) + '\n\n');
    } catch (_) {
      set.delete(client);
      try { client.res.end(); } catch (__) {}
    }
  }
}

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,X-Coc-Token',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readBody(req, maxLen) {
  const limit = maxLen || 6e6;
  return new Promise(function (resolve, reject) {
    let d = '';
    req.on('data', function (c) {
      d += c;
      if (d.length > limit) { req.destroy(); reject(new Error('body too large')); }
    });
    req.on('end', function () { try { resolve(d ? JSON.parse(d) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

function pruneAudioBank() {
  if (audioBank.size <= MAX_AUDIO_TRACKS) return;
  const entries = Array.from(audioBank.entries()).sort((a, b) => a[1].ts - b[1].ts);
  entries.slice(0, entries.length - MAX_AUDIO_TRACKS).forEach(([k]) => audioBank.delete(k));
}

const WEB_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml'
};

function serveWebAsset(res, pathname) {
  let rel = pathname === '/' || pathname === '/play' ? 'web-join.html' : pathname.replace(/^\/+/, '');
  try { rel = decodeURIComponent(rel); } catch (_) { return false; }
  if (!rel || !/^[\w./-]+$/.test(rel) || rel.includes('..') || rel.startsWith('/')) return false;
  if (rel === 'launcher.html' || rel === 'launcher.js') return false;
  const rootResolved = path.resolve(WEB_ROOT);
  const full = path.resolve(rootResolved, rel);
  if (!full.startsWith(rootResolved + path.sep)) return false;
  const ext = path.extname(full).toLowerCase();
  if (!WEB_MIME[ext]) return false;
  try {
    const stat = fs.statSync(full);
    if (!stat.isFile()) return false;
    const data = fs.readFileSync(full);
    res.writeHead(200, {
      'Content-Type': WEB_MIME[ext],
      'Cache-Control': 'no-cache'
    });
    res.end(data);
    return true;
  } catch (_) {
    return false;
  }
}

const server = http.createServer(function (req, res) {
  const u = new URL(req.url, 'http://localhost');

  if (req.method === 'OPTIONS') return send(res, 200, { ok: true });

  if (u.pathname === '/rooms') {
    const list = Object.keys(db.rooms).map(function (n) {
      return { room: n, players: Object.keys(db.rooms[n].roster).length, hasPassword: !!db.rooms[n].password };
    });
    return send(res, 200, { ok: true, rooms: list });
  }

  /* SSE real-time stream: GET /stream?room=NAME&since=NUM&token=TOK&id=ID&role=ROLE */
  if (req.method === 'GET' && u.pathname === '/stream') {
    const name = u.searchParams.get('room') || 'main';
    const r = db.rooms[name];
    if (!r) return send(res, 404, { ok: false, error: 'no such room' });
    const token = u.searchParams.get('token') || req.headers['x-coc-token'] || '';
    const auth = authInfo(r, token, u.searchParams.get('id'), u.searchParams.get('role'));
    if (!auth.ok) return send(res, 401, { ok: false, error: 'unauthorized' });

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });
    res.write(': connected\n\n');

    const since = parseInt(u.searchParams.get('since') || '0', 10) || 0;
    const missed = r.events
      .filter(e => e.seq > since && eventVisibleTo(e, auth.id, auth.role))
      .map(e => filterEventFor(e, auth.id, auth.role));
    res.write('event: init\ndata: ' + JSON.stringify({ seq: r.seq, events: missed, roster: r.roster }) + '\n\n');

    const client = { res, id: auth.id, role: auth.role, token };
    if (!roomStreams.has(name)) roomStreams.set(name, new Set());
    roomStreams.get(name).add(client);

    const ping = setInterval(() => {
      try { res.write(': ping\n\n'); } catch (_) { clearInterval(ping); }
    }, 20000);
    req.on('close', () => {
      clearInterval(ping);
      const set = roomStreams.get(name);
      if (set) { set.delete(client); if (!set.size) roomStreams.delete(name); }
    });
    return;
  }

  if (u.pathname === '/poll') {
    const name = u.searchParams.get('room') || 'main';
    const r = db.rooms[name];
    if (!r) return send(res, 200, { ok: false, error: 'no such room' });
    const token = u.searchParams.get('token') || req.headers['x-coc-token'] || '';
    const auth = authInfo(r, token, u.searchParams.get('id'), u.searchParams.get('role'));
    if (!auth.ok) return send(res, 401, { ok: false, error: 'unauthorized' });
    if (auth.id && r.roster[auth.id]) r.roster[auth.id].ts = Date.now();
    const since = parseInt(u.searchParams.get('since') || '0', 10) || 0;
    const evs = r.events
      .filter(function (e) { return e.seq > since && eventVisibleTo(e, auth.id, auth.role); })
      .map(function (e) { return filterEventFor(e, auth.id, auth.role); });
    return send(res, 200, { ok: true, seq: r.seq, events: evs, roster: r.roster });
  }

  if (u.pathname === '/state') {
    const name = u.searchParams.get('room') || 'main';
    const r = db.rooms[name];
    if (!r) return send(res, 200, { ok: false, error: 'no such room' });
    const token = u.searchParams.get('token') || req.headers['x-coc-token'] || '';
    const auth = authInfo(r, token, u.searchParams.get('id'), u.searchParams.get('role'));
    if (!auth.ok) return send(res, 401, { ok: false, error: 'unauthorized' });
    return send(res, 200, { ok: true, seq: r.seq, snapshot: filterSnapshotFor(r.snapshot, auth.id, auth.role), roster: r.roster });
  }

  if (req.method === 'POST' && u.pathname === '/create') {
    return readBody(req).then(function (b) {
      const name = b.room || 'main';
      const r = ensureRoom(name);
      const nextPw = b.password ? String(b.password) : null;
      if (r.password !== nextPw) r.tokens = {};
      r.password = nextPw;
      const token = issueToken(r, b.id || 'kp', 'kp');
      persist();
      send(res, 200, { ok: true, seq: r.seq, token: token });
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json' }); });
  }

  if (req.method === 'POST' && u.pathname === '/join') {
    return readBody(req).then(function (b) {
      const name = b.room || 'main';
      const exists = !!db.rooms[name];
      if (!exists && b.role !== 'kp') return send(res, 200, { ok: false, error: 'no such room' });
      const r = ensureRoom(name);
      if (r.password && r.password !== String(b.password || '')) return send(res, 200, { ok: false, error: 'wrong password' });
      const cid = (b && b.id) ? String(b.id) : '';
      const crole = (b && b.role) ? String(b.role) : '?';
      if (cid) r.roster[cid] = { role: crole, name: b.name || '', ts: Date.now() };
      const token = issueToken(r, cid, crole);
      persist();
      ssePush(name, 'roster', { seq: r.seq, roster: r.roster });
      send(res, 200, { ok: true, seq: r.seq, token: token, roster: r.roster, snapshot: filterSnapshotFor(r.snapshot, cid, crole) });
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json' }); });
  }

  if (req.method === 'POST' && u.pathname === '/leave') {
    return readBody(req).then(function (b) {
      const name = b.room || 'main';
      const r = db.rooms[name];
      if (r && b.id) delete r.roster[b.id];
      if (r && b.token && r.tokens) delete r.tokens[b.token];
      persist();
      if (r) ssePush(name, 'roster', { seq: r.seq, roster: r.roster });
      send(res, 200, { ok: true });
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json' }); });
  }

  if (req.method === 'POST' && u.pathname === '/event') {
    return readBody(req).then(function (b) {
      const name = b.room || 'main';
      const r = ensureRoom(name);
      const token = b.token || req.headers['x-coc-token'] || '';
      const auth = authInfo(r, token, b.from, b.role);
      if (!auth.ok) return send(res, 401, { ok: false, error: 'unauthorized' });
      if (b.from && r.roster[b.from]) r.roster[b.from].ts = Date.now();
      r.seq += 1;
      const ev = { seq: r.seq, from: b.from || '?', type: b.type || 'msg', payload: b.payload, ts: Date.now() };
      if (b.to) ev.to = String(b.to);
      r.events.push(ev);
      if (r.events.length > MAX_EVENTS) r.events.splice(0, r.events.length - MAX_EVENTS);
      if (b.type === 'imgdata') {
        let seen = 0;
        for (let i = r.events.length - 1; i >= 0; i--) {
          if (r.events[i].type !== 'imgdata') continue;
          seen += 1;
          if (seen > IMG_EVENTS) r.events.splice(i, 1);
        }
      }
      if (b.type === 'snapshot') r.snapshot = b.payload;
      persist();
      ssePush(name, 'ev', client => {
        if (!eventVisibleTo(ev, client.id, client.role)) return null;
        return { seq: r.seq, event: filterEventFor(ev, client.id, client.role), roster: r.roster };
      });
      send(res, 200, { ok: true, seq: r.seq });
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json' }); });
  }

  /* Ephemeral LAN audio upload & streaming for KP Soundboard / BGM */
  if (req.method === 'POST' && u.pathname === '/audio') {
    return readBody(req, Math.ceil(MAX_AUDIO_BYTES * 1.4)).then(function (b) {
      const name = b.room || 'main';
      const r = ensureRoom(name);
      const token = b.token || req.headers['x-coc-token'] || '';
      const auth = authInfo(r, token, b.from, 'kp');
      if (!auth.ok) return send(res, 401, { ok: false, error: 'unauthorized' });
      if (!b.data || typeof b.data !== 'string') return send(res, 400, { ok: false, error: 'missing audio data' });
      const buf = Buffer.from(b.data, 'base64');
      if (buf.length > MAX_AUDIO_BYTES) return send(res, 413, { ok: false, error: 'audio too large' });
      const id = (b.id && /^[\w-]{1,64}$/.test(b.id)) ? b.id : crypto.randomBytes(8).toString('hex');
      audioBank.set(id, { room: name, mime: String(b.mime || 'audio/mpeg'), name: String(b.name || 'track'), buf, ts: Date.now() });
      pruneAudioBank();
      send(res, 200, { ok: true, id: id, bytes: buf.length });
    }).catch(function () { send(res, 400, { ok: false, error: 'bad audio upload' }); });
  }

  if (req.method === 'GET' && u.pathname.startsWith('/audio/')) {
    const id = decodeURIComponent(u.pathname.slice('/audio/'.length));
    const item = audioBank.get(id);
    if (!item) return send(res, 404, { ok: false, error: 'audio not found' });
    const r = db.rooms[item.room];
    if (r) {
      const token = u.searchParams.get('token') || req.headers['x-coc-token'] || '';
      const auth = authInfo(r, token, u.searchParams.get('id'), u.searchParams.get('role'));
      if (!auth.ok) return send(res, 401, { ok: false, error: 'unauthorized' });
    }
    res.writeHead(200, {
      'Content-Type': item.mime,
      'Content-Length': item.buf.length,
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store'
    });
    return res.end(item.buf);
  }

  if (req.method === 'POST' && u.pathname === '/alive') {
    lastAlive = Date.now(); everAlive = true;
    if (shutdownTimer) {
      clearTimeout(shutdownTimer); shutdownTimer = null;
      log('网页又报上心跳了，撤销刚才的关闭请求（应该只是刷新了页面）。');
    }
    return send(res, 200, { ok: true, managed: MANAGED });
  }

  if (req.method === 'POST' && u.pathname === '/shutdown') {
    const ip = req.socket.remoteAddress || '';
    if (ip !== '127.0.0.1' && ip !== '::1' && ip !== '::ffff:127.0.0.1') {
      return send(res, 403, { ok: false, error: 'shutdown is local only' });
    }
    return readBody(req).then(function (b) {
      if (b && b.force) {
        log('收到关闭请求（手动），立即停服…');
        flush(); send(res, 200, { ok: true, closed: true });
        return setTimeout(function () { process.exit(0); }, 120);
      }
      if (MANAGED) {
        return send(res, 200, { ok: true, managed: true });
      }
      log('收到关闭请求（关网页），' + (SHUTDOWN_GRACE / 1000) + ' 秒内若网页重新报心跳就撤销——只在真关掉时才退出。');
      send(res, 200, { ok: true, closing: true, grace: SHUTDOWN_GRACE });
      if (shutdownTimer) clearTimeout(shutdownTimer);
      shutdownTimer = setTimeout(function () { log('网页已关闭，服务器退出。'); flush(); process.exit(0); }, SHUTDOWN_GRACE);
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json' }); });
  }

  if (req.method === 'GET' && serveWebAsset(res, u.pathname)) return;

  send(res, 404, { ok: false, error: 'not found' });
});

if (require.main === module) {
  server.on('error', function (err) {
    if (err.code === 'EADDRINUSE') log('启动失败：端口 ' + PORT + ' 已被其他程序占用。可在桌面端「联机」页换一个端口重启，或关闭占用端口的程序。');
    else if (err.code === 'EACCES') log('启动失败：没有权限监听端口 ' + PORT + '（1024 以下端口需要管理员权限）。');
    else log('启动失败：' + (err.message || err));
    process.exit(1);
  });
  ['SIGINT', 'SIGTERM'].forEach(function (sig) {
    process.on(sig, function () { log('收到 ' + sig + '，正在停服…'); flush(); process.exit(0); });
  });
  server.listen(PORT, '0.0.0.0', function () {
    log('同步服务器已启动，端口 ' + PORT + (MANAGED ? '（桌面托管）' : '') + '；存档=' + STORE_FILE);
  });
  process.on('message', function (message) {
    if (message && message.type === 'shutdown') {
      log('桌面应用退出，正在停服…');
      flush();
      process.exit(0);
    }
  });
  if (!MANAGED) {
    setInterval(function () {
      if (everAlive && Date.now() - lastAlive > ALIVE_SILENT) {
        log('5 分钟没有网页心跳，判定浏览器已关闭，服务器自动退出。');
        flush(); process.exit(0);
      }
    }, 10000).unref();
  }
}
