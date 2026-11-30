// COC online sync server - zero third-party dependency (Node core only).
// Rooms are partitioned by campaign name (?room=NAME). Each room optionally has a
// password set at creation. Within a room the server keeps: a monotonic seq, a
// ring buffer of the last MAX_EVENTS events, a roster of joined clients, and a
// snapshot blob (the last full state a client pushed, used for late joiners).
//
// Endpoints (all JSON):
//   GET  /rooms                    -> { ok, rooms:[{room,players,hasPassword,seq}] }
//   GET  /poll?room=NAME&since=NUM -> { ok, seq, events:[...], roster } | { ok:false, error:'no such room' }
//   GET  /state?room=NAME          -> { ok, seq, snapshot, roster }   (排查用：网页不请求它，晚进房间的人靠 /join 带回的 snapshot)
//   POST /create {room,password}   -> { ok, seq }   (KP opens/claims a room; empty password -> open)
//   POST /join   {room,password,id,role,name} -> { ok, seq, roster, snapshot } | { ok:false, error:'wrong password'|'no such room' }
//   POST /leave  {room,id}                    -> { ok:true }   (主动退房：KP 切团本挪去别的房间时，把旧房间在线名单里的那个自己摘掉；事件和快照一概不动)
//   POST /event  {room,from,type,payload}     -> { ok, seq }   (type:'snapshot' also stores payload as room snapshot)
//   POST /alive  {}                           -> { ok:true }   (KP 网页每 8 秒报平安；服务器靠这条心跳判断网页还在不在)
//   POST /shutdown {force?}                   -> { ok:true }   只接受本机(127.0.0.1/::1)，也只在网页关掉时由 KP 端调用：
//                  force 立即停服，否则等 12 秒，期间网页刷新重新报上心跳就撤销 —— 所以"关网页即停"不会误杀一次普通的 F5。
// 启动脚本用隐藏窗口拉起本进程，桌面上没有命令行：诊断信息一律写到同目录 server.log。
// Image bytes travel as type:'imgreq' / type:'imgdata' over the same /event channel; they are
// re-requestable, so the server keeps only a short in-memory tail and never persists them.
// Bodies are parsed as raw JSON text; the browser sends Content-Type:text/plain to
// avoid CORS preflight. Persistence: coc_rooms.json next to this file.
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 7788;
const STORE_FILE = process.env.COC_STORE || path.join(__dirname, 'coc_rooms.json');
const LOG_FILE = process.env.COC_LOG || path.join(__dirname, 'server.log');
const MAX_EVENTS = 2000;
const IMG_EVENTS = 40;
const SHUTDOWN_GRACE = 12000;     /* 关网页后等多久再退出：网页每 8 秒报一次心跳，刷新或另一个还开着的标签页都能撤销 */
const ALIVE_SILENT = 300000;      /* 5 分钟收不到网页心跳 = 浏览器真的没了（崩溃/被强杀） */
let lastAlive = Date.now(), everAlive = false, shutdownTimer = null;

/* The launcher starts this process with no console window, so everything worth telling
   the KP about goes to server.log next to this file. */
function log(msg) {
  const line = new Date().toLocaleString('zh-CN', { hour12: false }) + ' ' + msg;
  try { fs.appendFileSync(LOG_FILE, line + '\n'); } catch (e) { /* log is best-effort */ }
  console.log(line);
}
function flush() {
  try { fs.writeFileSync(STORE_FILE, JSON.stringify(diskView())); } catch (e) { log('存档写入失败：' + e.message); }
}

const db = { rooms: {} };
try {
  const loaded = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
  if (loaded && loaded.rooms) db.rooms = loaded.rooms;
} catch (e) { /* first run: empty */ }

function ensureRoom(name) {
  if (!db.rooms[name]) db.rooms[name] = { seq: 0, events: [], roster: {}, snapshot: null, password: null };
  return db.rooms[name];
}

let saveTimer = null;
/* imgdata events carry raw image bytes and are always re-requestable by the peer,
   so they stay in a short in-memory tail and are never written to disk. */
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
function persist() {
  if (saveTimer) return;
  saveTimer = setTimeout(function () {
    saveTimer = null;
    try { fs.writeFileSync(STORE_FILE, JSON.stringify(diskView())); } catch (e) {}
  }, 300);
}

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readBody(req) {
  return new Promise(function (resolve, reject) {
    let d = '';
    req.on('data', function (c) { d += c; if (d.length > 5e6) req.destroy(); });
    req.on('end', function () { try { resolve(d ? JSON.parse(d) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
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

  if (u.pathname === '/poll') {
    const name = u.searchParams.get('room') || 'main';
    const r = db.rooms[name];
    if (!r) return send(res, 200, { ok: false, error: 'no such room' });
    const since = parseInt(u.searchParams.get('since') || '0', 10) || 0;
    const evs = r.events.filter(function (e) { return e.seq > since; });
    return send(res, 200, { ok: true, seq: r.seq, events: evs, roster: r.roster });
  }

  if (u.pathname === '/state') {
    const name = u.searchParams.get('room') || 'main';
    const r = db.rooms[name];
    if (!r) return send(res, 200, { ok: false, error: 'no such room' });
    return send(res, 200, { ok: true, seq: r.seq, snapshot: r.snapshot, roster: r.roster });
  }

  if (req.method === 'POST' && u.pathname === '/create') {
    return readBody(req).then(function (b) {
      const name = b.room || 'main';
      const r = ensureRoom(name);
      r.password = b.password ? String(b.password) : null;
      persist();
      send(res, 200, { ok: true, seq: r.seq });
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json' }); });
  }

  if (req.method === 'POST' && u.pathname === '/join') {
    return readBody(req).then(function (b) {
      const name = b.room || 'main';
      const exists = !!db.rooms[name];
      if (!exists && b.role !== 'kp') return send(res, 200, { ok: false, error: 'no such room' });
      const r = ensureRoom(name);
      if (r.password && r.password !== String(b.password || '')) return send(res, 200, { ok: false, error: 'wrong password' });
      if (b && b.id) r.roster[b.id] = { role: b.role || '?', name: b.name || '', ts: Date.now() };
      persist();
      send(res, 200, { ok: true, seq: r.seq, roster: r.roster, snapshot: r.snapshot });
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json' }); });
  }

  /* 主动退房：只删名单里的这个人，房间的事件、快照、密码都留着——切回来还能接着跑。 */
  if (req.method === 'POST' && u.pathname === '/leave') {
    return readBody(req).then(function (b) {
      const r = db.rooms[b.room || 'main'];
      if (r && b.id) delete r.roster[b.id];
      persist();
      send(res, 200, { ok: true });
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json' }); });
  }

  if (req.method === 'POST' && u.pathname === '/event') {
    return readBody(req).then(function (b) {
      const name = b.room || 'main';
      const r = ensureRoom(name);
      r.seq += 1;
      const ev = { seq: r.seq, from: b.from || '?', type: b.type || 'msg', payload: b.payload, ts: Date.now() };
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
      send(res, 200, { ok: true, seq: r.seq });
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json' }); });
  }

  /* Only this machine may stop the server: the web page calls it when the KP ends the
     session, and the PL side lives on other machines where 127.0.0.1 is their own box. */
  if (req.method === 'POST' && u.pathname === '/alive') {
    lastAlive = Date.now(); everAlive = true;
    if (shutdownTimer) {
      clearTimeout(shutdownTimer); shutdownTimer = null;
      log('网页又报上心跳了，撤销刚才的关闭请求（应该只是刷新了页面）。');
    }
    return send(res, 200, { ok: true });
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
      log('收到关闭请求（关网页），' + (SHUTDOWN_GRACE / 1000) + ' 秒内若网页重新报心跳就撤销——只在真关掉时才退出。');
      send(res, 200, { ok: true, closing: true, grace: SHUTDOWN_GRACE });
      if (shutdownTimer) clearTimeout(shutdownTimer);
      shutdownTimer = setTimeout(function () { log('网页已关闭，服务器退出。'); flush(); process.exit(0); }, SHUTDOWN_GRACE);
    }).catch(function () { send(res, 400, { ok: false, error: 'bad json' }); });
  }

  send(res, 404, { ok: false, error: 'not found' });
});

if (require.main === module) {
  server.on('error', function (err) {
    if (err.code === 'EADDRINUSE') log('启动失败：端口 ' + PORT + ' 已被其他程序占用。关掉占用者，或让 KP 改用别的端口（在 server.js 同目录建一个 start 环境变量 PORT=7789 的启动方式）。');
    else if (err.code === 'EACCES') log('启动失败：没有权限监听端口 ' + PORT + '（1024 以下端口需要管理员权限）。');
    else log('启动失败：' + (err.message || err));
    process.exit(1);
  });
  ['SIGINT', 'SIGTERM'].forEach(function (sig) {
    process.on(sig, function () { log('收到 ' + sig + '，正在停服…'); flush(); process.exit(0); });
  });
  server.listen(PORT, '0.0.0.0', function () {
    log('同步服务器已启动，端口 ' + PORT + '；存档=' + STORE_FILE);
  });
  process.on('message', function (message) {
    if (message && message.type === 'shutdown') {
      log('桌面应用退出，正在停服…');
      flush();
      process.exit(0);
    }
  });
  /* 浏览器崩溃或被强杀时，pagehide 来不及发——靠心跳断了自收。
     只在真的收到过心跳之后才生效，免得把"起了服务器但没人打开网页"这种情况误杀。 */
  setInterval(function () {
    if (everAlive && Date.now() - lastAlive > ALIVE_SILENT) {
      log('5 分钟没有网页心跳，判定浏览器已关闭，服务器自动退出。');
      flush(); process.exit(0);
    }
  }, 10000).unref();
}
