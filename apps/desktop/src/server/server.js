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
const { createPluginHost } = require('./plugin-host');

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 7788;
const HOST_VERSION = process.env.COC_HOST_VERSION || '1.7.0';
const STORE_FILE = process.env.COC_STORE || path.join(__dirname, 'coc_rooms.json');
const PROFILES_FILE = process.env.COC_PROFILES || path.join(path.dirname(STORE_FILE), 'coc_profiles.json');
const LOG_FILE = process.env.COC_LOG || path.join(__dirname, 'server.log');
const WEB_ROOT = process.env.COC_WEB_ROOT || path.join(__dirname, '..', 'renderer');
const PLUGINS_DIR = process.env.COC_PLUGINS_DIR || '';
const PLUGINS_CONFIG = process.env.COC_PLUGINS_CONFIG || '';
const PLUGINS_DATA_DIR = process.env.COC_PLUGINS_DATA_DIR || path.join(path.dirname(STORE_FILE), 'plugins-data');
const EXTRA_PLUGINS = (process.env.COC_EXTRA_PLUGINS || '').split(path.delimiter).filter(Boolean);
const MANAGED = process.env.COC_MANAGED === '1';
const MAX_EVENTS = 2000;
const IMG_EVENTS = 40;
const MAX_AUDIO_TRACKS = 32;
const MAX_AUDIO_BYTES = 26 * 1024 * 1024;
const MAX_PROFILE_BYTES = 8 * 1024 * 1024;
const MAX_PROFILES = 64;
const MIGRATE_TTL_MS = 15 * 60 * 1000;
const MIGRATE_MAX_CODES = 64;
const MIGRATE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const SHUTDOWN_GRACE = 12000;
const ALIVE_SILENT = 300000;
let lastAlive = Date.now(), everAlive = false, shutdownTimer = null;

function log(msg) {
  const line = new Date().toLocaleString('zh-CN', { hour12: false }) + ' ' + msg;
  try { fs.appendFileSync(LOG_FILE, line + '\n'); } catch (e) { /* best-effort */ }
  console.log(line);
}

const db = { rooms: {} };
const profileDb = { accounts: {} }; // normalizedKey -> { account, salt, hash, updatedAt, bundle }
const migrations = new Map();       // CODE -> { bundle, createdAt, expiresAt, claims }
const roomStreams = new Map(); // roomName -> Set<{ res, id, role, token }>
const audioBank = new Map();   // audioId -> { room, mime, name, buf, ts }

try {
  const loaded = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
  if (loaded && loaded.rooms) db.rooms = loaded.rooms;
} catch (e) { /* first run */ }

try {
  const loadedProfiles = JSON.parse(fs.readFileSync(PROFILES_FILE, 'utf8'));
  if (loadedProfiles && loadedProfiles.accounts && typeof loadedProfiles.accounts === 'object') {
    profileDb.accounts = loadedProfiles.accounts;
  }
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

function authInfo(r, token, fallbackId, fallbackRole, req) {
  const local = !req || isLocalReq(req);
  if (token && r.tokens && r.tokens[token]) {
    const info = r.tokens[token];
    if (info.role === 'kp' && !local) return { ok: false };
    info.ts = Date.now();
    return { ok: true, id: info.id || fallbackId || '', role: info.role || fallbackRole || '?' };
  }
  if (!r.password) {
    let effRole = fallbackRole || '?';
    if (effRole === 'kp' && !local) effRole = 'pl';
    return { ok: true, id: fallbackId || '', role: effRole };
  }
  return { ok: false };
}

/* Defense-in-depth map sanitizer: never leak hidden pins, unrevealed secret overlays/snapZones, or KP-only notes */
function sanitizeMapForViewer(map) {
  if (!map || typeof map !== 'object') return map;
  const out = Object.assign({}, map);
  const revealedSec = new Set();
  if (Array.isArray(map.overlays)) {
    out.overlays = map.overlays
      .filter(function (o) { return o && o.revealed; })
      .map(function (o) {
        if (o.name) revealedSec.add(String(o.name).trim());
        return { id: o.id, name: o.name, imgId: o.imgId, x: o.x, y: o.y, w: o.w, h: o.h, revealed: true };
      });
  }
  const hiddenZoneIds = new Set();
  if (Array.isArray(map.snapZones)) {
    out.snapZones = map.snapZones.filter(function (z) {
      if (!z || typeof z !== 'object') return false;
      const sg = String(z.secretGroup || '').trim();
      if (sg && !revealedSec.has(sg)) {
        if (z.id) hiddenZoneIds.add(String(z.id));
        return false;
      }
      return true;
    }).map(function (z) {
      const clean = Object.assign({}, z);
      delete clean.secretGroup;
      return clean;
    });
  }
  if (Array.isArray(map.pins)) {
    out.pins = map.pins
      .filter(function (p) { return p && !p.hidden; })
      .map(function (p) {
        const clean = Object.assign({}, p);
        delete clean.hidden;
        delete clean.kpNote;
        delete clean.secretGroup;
        if (clean.zoneId && hiddenZoneIds.has(String(clean.zoneId))) {
          delete clean.zoneId;
          delete clean.zoneName;
        }
        return clean;
      });
  }
  return out;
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
    if (Array.isArray(v.locations)) {
      v.locations = v.locations.map(function (l) {
        if (!l || !l.map) return l;
        return Object.assign({}, l, { map: sanitizeMapForViewer(l.map) });
      });
      if (v.activeMapLocId && !v.locations.some(function (l) { return l && l.id === v.activeMapLocId; })) {
        v.activeMapLocId = null;
      }
    } else if (v.activeMapLocId) {
      v.activeMapLocId = null;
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
  if (ev.type === 'map_push') return viewerRole === 'kp';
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
      events: r.events.filter(function (e) { return e.type !== 'imgdata' && e.type !== 'map_push'; })
    });
  });
  return out;
}

function flush() {
  try { fs.writeFileSync(STORE_FILE, JSON.stringify(diskView())); } catch (e) { log('存档写入失败：' + e.message); }
  try { fs.writeFileSync(PROFILES_FILE, JSON.stringify(profileDb)); } catch (e) { log('玩家云存档写入失败：' + e.message); }
}

let saveTimer = null;
function persist() {
  if (saveTimer) return;
  saveTimer = setTimeout(function () {
    saveTimer = null;
    try { fs.writeFileSync(STORE_FILE, JSON.stringify(diskView())); } catch (e) {}
  }, 300);
}

let profileSaveTimer = null;
function persistProfiles() {
  if (profileSaveTimer) return;
  profileSaveTimer = setTimeout(function () {
    profileSaveTimer = null;
    try { fs.writeFileSync(PROFILES_FILE, JSON.stringify(profileDb)); } catch (e) {}
  }, 300);
}

function normalizeAccountKey(raw) {
  return String(raw || '').trim().slice(0, 40).toLowerCase();
}

function hashPin(pin, salt) {
  return crypto.scryptSync(String(pin || ''), String(salt || ''), 32).toString('hex');
}

function verifyPin(pin, salt, expectedHex) {
  if (!salt || !expectedHex) return false;
  const got = Buffer.from(hashPin(pin, salt), 'hex');
  const exp = Buffer.from(String(expectedHex), 'hex');
  if (got.length !== exp.length) return false;
  return crypto.timingSafeEqual(got, exp);
}

function pruneMigrations() {
  const now = Date.now();
  for (const [code, item] of Array.from(migrations.entries())) {
    if (!item || item.expiresAt <= now) migrations.delete(code);
  }
  if (migrations.size > MIGRATE_MAX_CODES) {
    const entries = Array.from(migrations.entries()).sort((a, b) => a[1].createdAt - b[1].createdAt);
    entries.slice(0, entries.length - MIGRATE_MAX_CODES).forEach(([k]) => migrations.delete(k));
  }
}

function genMigrateCode() {
  for (let tries = 0; tries < 20; tries++) {
    const bytes = crypto.randomBytes(6);
    let out = '';
    for (let i = 0; i < 6; i++) out += MIGRATE_ALPHABET[bytes[i] % MIGRATE_ALPHABET.length];
    if (!migrations.has(out)) return out;
  }
  return crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
}

function pruneProfiles() {
  const keys = Object.keys(profileDb.accounts);
  if (keys.length <= MAX_PROFILES) return;
  keys.sort((a, b) => (profileDb.accounts[a].updatedAt || 0) - (profileDb.accounts[b].updatedAt || 0));
  keys.slice(0, keys.length - MAX_PROFILES).forEach(k => delete profileDb.accounts[k]);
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
    'Access-Control-Allow-Private-Network': 'true',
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
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml'
};

function isLocalReq(req) {
  const ip = (req && req.socket && req.socket.remoteAddress) || '';
  if (ip !== '127.0.0.1' && ip !== '::1' && ip !== '::ffff:127.0.0.1') return false;
  const h = (req && req.headers) || {};
  // Block traffic arriving through public reverse tunnels (SSH / Cloudflare / reverse proxy)
  if (h['x-forwarded-for'] || h['forwarded'] || h['cf-connecting-ip'] || h['x-real-ip'] || h['x-forwarded-host']) return false;
  const host = String(h.host || '').trim().toLowerCase();
  if (host && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return false;
  return true;
}

const rateBuckets = new Map();
function clientIpKey(req) {
  const h = (req && req.headers) || {};
  const xff = String(h['cf-connecting-ip'] || h['x-real-ip'] || h['x-forwarded-for'] || '').split(',')[0].trim();
  return xff || ((req && req.socket && req.socket.remoteAddress) || 'unknown');
}
function checkRateLimit(req, bucket, limitPerMin) {
  const now = Date.now();
  const key = bucket + '|' + clientIpKey(req);
  let arr = rateBuckets.get(key);
  if (!arr) { arr = []; rateBuckets.set(key, arr); }
  while (arr.length && now - arr[0] > 60000) arr.shift();
  if (arr.length >= limitPerMin) return false;
  arr.push(now);
  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (!v.length || now - v[v.length - 1] > 120000) rateBuckets.delete(k);
    }
  }
  return true;
}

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
  if (pluginHost && pluginHost.handleHttp(req, res, u)) return;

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
    const auth = authInfo(r, token, u.searchParams.get('id'), u.searchParams.get('role'), req);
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
    const auth = authInfo(r, token, u.searchParams.get('id'), u.searchParams.get('role'), req);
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
    const auth = authInfo(r, token, u.searchParams.get('id'), u.searchParams.get('role'), req);
    if (!auth.ok) return send(res, 401, { ok: false, error: 'unauthorized' });
    return send(res, 200, { ok: true, seq: r.seq, snapshot: filterSnapshotFor(r.snapshot, auth.id, auth.role), roster: r.roster });
  }

  if (req.method === 'POST' && u.pathname === '/create') {
    if (!isLocalReq(req)) return send(res, 403, { ok: false, error: 'only local KP host can create rooms' });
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
      const crole = (b && b.role) ? String(b.role) : '?';
      if (crole === 'kp' && !isLocalReq(req)) {
        return send(res, 403, { ok: false, error: '仅房主本机允许以 KP 身份接入，远端设备只能作为 PL 或 OB 加入' });
      }
      const exists = !!db.rooms[name];
      if (!exists && crole !== 'kp') return send(res, 200, { ok: false, error: 'no such room' });
      const r = ensureRoom(name);
      if (r.password && r.password !== String(b.password || '')) return send(res, 200, { ok: false, error: 'wrong password' });
      const cid = (b && b.id) ? String(b.id) : '';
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
      const auth = authInfo(r, token, b.from, b.role, req);
      if (!auth.ok) return send(res, 401, { ok: false, error: 'unauthorized' });
      if ((b.type === 'snapshot' || b.type === 'map_push') && (auth.role !== 'kp' || !isLocalReq(req))) {
        return send(res, 403, { ok: false, error: 'only local KP host can publish authoritative snapshots' });
      }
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

  /* Local-only bridge for external COC-MAP editor to list KP's current locations */
  if (req.method === 'GET' && u.pathname === '/map-bridge/locations') {
    if (!isLocalReq(req)) {
      return send(res, 403, { ok: false, error: 'map-bridge is local only' });
    }
    const name = u.searchParams.get('room') || Object.keys(db.rooms)[0] || 'main';
    const r = db.rooms[name];
    if (!r) return send(res, 200, { ok: true, room: name, title: '', locations: [] });
    const v = (r.snapshot && r.snapshot.view) ? r.snapshot.view : {};
    const seen = new Set();
    const locations = [];
    const pushLoc = function (l, revealedFlag) {
      if (!l || !l.id || seen.has(l.id)) return;
      seen.add(l.id);
      locations.push({
        id: String(l.id),
        name: String(l.name || '未命名地点'),
        parent: l.parent ? String(l.parent) : null,
        revealed: revealedFlag !== undefined ? !!revealedFlag : !!l.revealed,
        hasMap: !!(l.map && l.map.imgId)
      });
    };
    if (Array.isArray(v.locations)) v.locations.forEach(function (l) { pushLoc(l, l.revealed); });
    if (v.privateViews && typeof v.privateViews === 'object') {
      Object.keys(v.privateViews).forEach(function (oid) {
        const pv = v.privateViews[oid];
        if (pv && Array.isArray(pv.locations)) {
          pv.locations.forEach(function (l) { pushLoc(l, false); });
        }
      });
    }
    return send(res, 200, { ok: true, room: name, title: String(v.title || ''), locations: locations });
  }

  /* Local-only bridge for external COC-MAP editor to push finished base map(s), secret overlays & child locations straight into KP's room */
  if (req.method === 'POST' && u.pathname === '/map-push') {
    if (!isLocalReq(req)) {
      return send(res, 403, { ok: false, error: 'map-push is local only' });
    }
    return readBody(req, 36e6).then(function (b) {
      const name = b.room || Object.keys(db.rooms)[0] || 'main';
      const r = ensureRoom(name);
      const sanitizeSecrets = function (list) {
        return Array.isArray(list)
          ? list
              .filter(function (s) { return s && typeof s.data === 'string' && /^data:image\//i.test(s.data); })
              .slice(0, 24)
              .map(function (s, idx) {
                return {
                  id: String(s.id || ('sec_' + idx)).slice(0, 64),
                  name: String(s.name || '隐藏区域').slice(0, 60),
                  x: Number(s.x) || 0,
                  y: Number(s.y) || 0,
                  w: Number(s.w) || 0.2,
                  h: Number(s.h) || 0.2,
                  data: s.data
                };
              })
          : [];
      };
      const sanitizeSnapZones = function (list) {
        return Array.isArray(list)
          ? list
              .filter(function (z) { return z && z.name; })
              .slice(0, 120)
              .map(function (z, idx) {
                const x = Math.max(0, Math.min(1, Number(z.x) || 0));
                const y = Math.max(0, Math.min(1, Number(z.y) || 0));
                const w = Math.max(0.005, Math.min(1, Number(z.w) || 0.05));
                const h = Math.max(0.005, Math.min(1, Number(z.h) || 0.05));
                return {
                  id: String(z.id || ('sz_' + idx)).slice(0, 64),
                  name: String(z.name || '').trim().slice(0, 60),
                  kind: /^(room|landmark|zone|object)$/.test(z.kind) ? z.kind : 'room',
                  shape: z.shape === 'ellipse' ? 'ellipse' : 'rect',
                  x: x,
                  y: y,
                  w: w,
                  h: h,
                  cx: Math.max(0, Math.min(1, Number(z.cx) || (x + w / 2))),
                  cy: Math.max(0, Math.min(1, Number(z.cy) || (y + h / 2))),
                  secretGroup: z.secretGroup ? String(z.secretGroup).slice(0, 60) : ''
                };
              })
          : [];
      };
      const rawBatchFloors = Array.isArray(b.batchFloors)
        ? b.batchFloors
            .filter(function (fl) { return fl && typeof fl.data === 'string' && /^data:image\//i.test(fl.data); })
            .slice(0, 16)
            .map(function (fl, idx) {
              return {
                floorId: String(fl.floorId || ('fl_' + idx)).slice(0, 64),
                floorName: String(fl.floorName || ('楼层 ' + (idx + 1))).slice(0, 60),
                name: String(fl.name || fl.floorName || '楼层底图.png').slice(0, 100),
                w: Math.max(1, Math.round(+fl.w || 1600)),
                h: Math.max(1, Math.round(+fl.h || 1000)),
                data: fl.data,
                pins: Array.isArray(fl.pins) ? fl.pins.slice(0, 150) : [],
                secretAreas: sanitizeSecrets(fl.secretAreas),
                snapZones: sanitizeSnapZones(fl.snapZones),
                isActive: !!fl.isActive
              };
            })
        : [];
      const hasSingleData = typeof b.data === 'string' && /^data:image\//i.test(b.data);
      if (!hasSingleData && rawBatchFloors.length === 0) {
        return send(res, 400, { ok: false, error: 'missing image data url' });
      }
      const rawPins = Array.isArray(b.pins) ? b.pins.slice(0, 150) : [];
      const rawSecrets = sanitizeSecrets(b.secretAreas);
      const rawSnapZones = sanitizeSnapZones(b.snapZones);
      const rawChildLocations = Array.isArray(b.childLocations)
        ? b.childLocations
            .filter(function (c) { return c && c.name; })
            .slice(0, 60)
            .map(function (c, idx) {
              return {
                id: String(c.id || ('cm_loc_' + idx)).slice(0, 64),
                name: String(c.name || '').trim().slice(0, 60),
                desc: String(c.desc || '').slice(0, 200),
                revealed: c.revealed !== false,
                x: Math.max(0, Math.min(1, Number(c.x) || 0.5)),
                y: Math.max(0, Math.min(1, Number(c.y) || 0.5)),
                secretGroup: c.secretGroup ? String(c.secretGroup).slice(0, 60) : ''
              };
            })
        : [];
      r.seq += 1;
      const ev = {
        seq: r.seq,
        from: 'coc_map_bridge',
        type: 'map_push',
        payload: {
          name: String(b.name || 'COC-MAP 导入底图.png').slice(0, 100),
          locId: b.locId ? String(b.locId) : '',
          w: Math.max(1, Math.round(+b.w || 1600)),
          h: Math.max(1, Math.round(+b.h || 1000)),
          data: hasSingleData ? b.data : '',
          pins: rawPins,
          replacePins: !!b.replacePins,
          secretAreas: rawSecrets,
          snapZones: rawSnapZones,
          childLocations: rawChildLocations,
          batchFloors: rawBatchFloors
        },
        ts: Date.now()
      };
      r.events.push(ev);
      if (r.events.length > MAX_EVENTS) r.events.splice(0, r.events.length - MAX_EVENTS);
      ssePush(name, 'ev', client => {
        if (!eventVisibleTo(ev, client.id, client.role)) return null;
        return { seq: r.seq, event: ev, roster: r.roster };
      });
      send(res, 200, { ok: true, room: name, seq: r.seq, floors: rawBatchFloors.length, childLocations: rawChildLocations.length });
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json' }); });
  }

  /* Ephemeral device migration code (6-char, 15 min TTL) for PC <-> Phone/Tablet handoff */
  if (req.method === 'POST' && u.pathname === '/migrate/create') {
    return readBody(req, MAX_PROFILE_BYTES).then(function (b) {
      const bundle = b && b.bundle;
      if (!bundle || typeof bundle !== 'object' || bundle.__type !== 'coc-pl-profile') {
        return send(res, 400, { ok: false, error: 'invalid profile bundle' });
      }
      pruneMigrations();
      const code = genMigrateCode();
      const now = Date.now();
      migrations.set(code, { bundle: bundle, createdAt: now, expiresAt: now + MIGRATE_TTL_MS, claims: 0 });
      send(res, 200, { ok: true, code: code, expiresAt: now + MIGRATE_TTL_MS, ttlSec: Math.round(MIGRATE_TTL_MS / 1000) });
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json or too large' }); });
  }

  if (req.method === 'POST' && u.pathname === '/migrate/claim') {
    if (!checkRateLimit(req, 'migrate', 15)) {
      return send(res, 429, { ok: false, error: 'too many attempts, please wait a minute' });
    }
    return readBody(req).then(function (b) {
      pruneMigrations();
      const code = String((b && b.code) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!code) return send(res, 400, { ok: false, error: 'missing code' });
      const item = migrations.get(code);
      if (!item || item.expiresAt <= Date.now()) {
        migrations.delete(code);
        return send(res, 404, { ok: false, error: 'code invalid or expired' });
      }
      item.claims += 1;
      const bundle = item.bundle;
      if (item.claims >= 3) migrations.delete(code);
      send(res, 200, { ok: true, bundle: bundle });
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json' }); });
  }

  /* Persistent KP-hosted player profile vault (survives KP IP/port changes & Safari cache eviction) */
  if (req.method === 'POST' && u.pathname === '/profile/save') {
    return readBody(req, MAX_PROFILE_BYTES).then(function (b) {
      const account = String((b && b.account) || '').trim().slice(0, 40);
      const key = normalizeAccountKey(account);
      const pin = String((b && b.pin) || '').trim();
      const bundle = b && b.bundle;
      if (!key) return send(res, 400, { ok: false, error: 'missing account' });
      if (pin.length < 4 || pin.length > 64) return send(res, 400, { ok: false, error: 'pin must be 4-64 chars' });
      if (!bundle || typeof bundle !== 'object' || bundle.__type !== 'coc-pl-profile') {
        return send(res, 400, { ok: false, error: 'invalid profile bundle' });
      }
      const existing = profileDb.accounts[key];
      if (existing) {
        if (!verifyPin(pin, existing.salt, existing.hash)) {
          return send(res, 401, { ok: false, error: 'wrong pin' });
        }
        existing.account = account;
        existing.updatedAt = Date.now();
        existing.bundle = bundle;
      } else {
        const salt = crypto.randomBytes(16).toString('hex');
        profileDb.accounts[key] = {
          account: account,
          salt: salt,
          hash: hashPin(pin, salt),
          updatedAt: Date.now(),
          bundle: bundle
        };
        pruneProfiles();
      }
      persistProfiles();
      send(res, 200, { ok: true, account: account, updatedAt: profileDb.accounts[key].updatedAt });
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json or too large' }); });
  }

  if (req.method === 'POST' && u.pathname === '/profile/load') {
    if (!checkRateLimit(req, 'profile_load', 15)) {
      return send(res, 429, { ok: false, error: 'too many attempts, please wait a minute' });
    }
    return readBody(req).then(function (b) {
      const key = normalizeAccountKey(b && b.account);
      const pin = String((b && b.pin) || '').trim();
      if (!key) return send(res, 400, { ok: false, error: 'missing account' });
      const existing = profileDb.accounts[key];
      if (!existing) return send(res, 404, { ok: false, error: 'profile not found' });
      if (!verifyPin(pin, existing.salt, existing.hash)) {
        return send(res, 401, { ok: false, error: 'wrong pin' });
      }
      send(res, 200, { ok: true, account: existing.account, updatedAt: existing.updatedAt, bundle: existing.bundle });
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json' }); });
  }

  if (req.method === 'POST' && u.pathname === '/profile/delete') {
    if (!checkRateLimit(req, 'profile_del', 10)) {
      return send(res, 429, { ok: false, error: 'too many attempts, please wait a minute' });
    }
    return readBody(req).then(function (b) {
      const key = normalizeAccountKey(b && b.account);
      const pin = String((b && b.pin) || '').trim();
      const existing = profileDb.accounts[key];
      if (!existing) return send(res, 404, { ok: false, error: 'profile not found' });
      if (!verifyPin(pin, existing.salt, existing.hash)) {
        return send(res, 401, { ok: false, error: 'wrong pin' });
      }
      delete profileDb.accounts[key];
      persistProfiles();
      send(res, 200, { ok: true });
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
    if (!isLocalReq(req)) {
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

  /* Local-only bundled COC-MAP Studio hosting (zero Node.js / .bat required for end users) */
  if (req.method === 'GET' && (u.pathname === '/map-studio' || u.pathname.startsWith('/map-studio/'))) {
    if (!isLocalReq(req)) {
      return send(res, 403, { ok: false, error: 'map-studio is local only' });
    }
    if (u.pathname === '/map-studio') {
      res.writeHead(302, { Location: '/map-studio/' });
      return res.end();
    }
    const targetPath = u.pathname === '/map-studio/' ? '/map-studio/index.html' : u.pathname;
    if (serveWebAsset(res, targetPath)) return;
    return send(res, 404, { ok: false, error: 'map-studio asset not found' });
  }

  if (req.method === 'GET' && serveWebAsset(res, u.pathname)) return;

  send(res, 404, { ok: false, error: 'not found' });
});

const pluginHost = createPluginHost({
  httpServer: server,
  getPort: () => {
    const a = server.address();
    return (a && typeof a === 'object' && a.port) ? a.port : PORT;
  },
  hostVersion: HOST_VERSION,
  pluginsDir: PLUGINS_DIR,
  pluginsConfigFile: PLUGINS_CONFIG,
  pluginsDataDir: PLUGINS_DATA_DIR,
  extraDirs: EXTRA_PLUGINS,
  getHostRooms: () => Object.keys(db.rooms).map(n => ({
    room: n,
    players: Object.keys(db.rooms[n].roster || {}).length,
    hasPassword: !!db.rooms[n].password
  })),
  getHostRoomSnapshot: roomName => {
    const r = db.rooms[roomName];
    return r ? r.snapshot : null;
  },
  getHostMedia: imgId => {
    const safeId = String(imgId || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(safeId)) return '';
    // 1. Check recent in-memory imgdata events across active rooms
    const roomNames = Object.keys(db.rooms);
    for (let i = 0; i < roomNames.length; i++) {
      const evs = (db.rooms[roomNames[i]] && db.rooms[roomNames[i]].events) || [];
      for (let j = evs.length - 1; j >= 0; j--) {
        const ev = evs[j];
        if (ev && ev.type === 'imgdata' && ev.payload && ev.payload.id === safeId && typeof ev.payload.data === 'string') {
          return ev.payload.data;
        }
      }
    }
    // 2. Fallback to desktop KP disk media directory (<userData>/media/kp/<bucket>/<id>.dat)
    const userDataGuess = path.resolve(path.dirname(STORE_FILE), '..');
    const kpMediaRoot = path.join(userDataGuess, 'media', 'kp');
    try {
      if (fs.existsSync(kpMediaRoot)) {
        const buckets = fs.readdirSync(kpMediaRoot);
        for (let b = 0; b < buckets.length; b++) {
          const full = path.join(kpMediaRoot, buckets[b], safeId + '.dat');
          if (fs.existsSync(full) && fs.statSync(full).isFile()) {
            return fs.readFileSync(full, 'utf8');
          }
        }
      }
    } catch (_) {}
    return '';
  },
  isLocalReq,
  log
});

if (require.main === module) {
  let fellBackToIpv4 = false;
  server.on('error', function (err) {
    if (!fellBackToIpv4 && (err.code === 'EAFNOSUPPORT' || err.code === 'EADDRNOTAVAIL' || err.code === 'EINVAL')) {
      fellBackToIpv4 = true;
      log('系统未启用 IPv6 双栈，自动回退仅 IPv4 监听 0.0.0.0:' + PORT);
      server.listen(PORT, '0.0.0.0', function () {
        log('同步服务器已启动，端口 ' + PORT + (MANAGED ? '（桌面托管）' : '') + '；存档=' + STORE_FILE);
      });
      return;
    }
    if (err.code === 'EADDRINUSE') log('启动失败：端口 ' + PORT + ' 已被其他程序占用。可在桌面端「联机」页换一个端口重启，或关闭占用端口的程序。');
    else if (err.code === 'EACCES') log('启动失败：没有权限监听端口 ' + PORT + '（1024 以下端口需要管理员权限）。');
    else log('启动失败：' + (err.message || err));
    process.exit(1);
  });
  ['SIGINT', 'SIGTERM'].forEach(function (sig) {
    process.on(sig, function () { log('收到 ' + sig + '，正在停服…'); pluginHost.disposeAll().catch(() => {}); flush(); process.exit(0); });
  });
  pluginHost.loadAll().catch(err => log('[plugin-host] 加载异常：' + err.message)).finally(function () {
    server.listen({ port: PORT, host: '::', ipv6Only: false }, function () {
      log('同步服务器已启动（IPv4/IPv6 双栈），端口 ' + PORT + (MANAGED ? '（桌面托管）' : '') + '；存档=' + STORE_FILE);
    });
  });
  process.on('message', function (message) {
    if (message && message.type === 'shutdown') {
      log('桌面应用退出，正在停服…');
      pluginHost.disposeAll().catch(() => {});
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
