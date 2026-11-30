const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawn } = require('node:child_process');
const net = require('node:net');
const { findUninstaller, uninstallArguments } = require('../src/main/uninstall');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src/renderer/console.html'), 'utf8');

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

function request(port, route, body) {
  return fetch('http://127.0.0.1:' + port + route, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: body === undefined ? undefined : JSON.stringify(body)
  }).then(response => response.json());
}

test('runtime role selects the matching legacy storage prefix', () => {
  const roleSource = fs.readFileSync(path.join(root, 'src/renderer/role.js'), 'utf8');
  for (const role of ['kp', 'pl', 'ob']) {
    const context = { location: { search: '?role=' + role }, window: {}, URLSearchParams };
    vm.runInNewContext(roleSource, context);
    assert.equal(context.window.COC_ROLE, role);
  }
  assert.match(html, /function ls\(suffix\)\{ return "coc_" \+ PKG \+ "_" \+ suffix; \}/);
  assert.doesNotMatch(html, /var PKG = "kp"/);
});

test('preload exposes no generic filesystem or Node bridge', () => {
  const source = fs.readFileSync(path.join(root, 'src/preload/preload.js'), 'utf8');
  assert.match(source, /contextBridge\.exposeInMainWorld/);
  assert.doesNotMatch(source, /ipcRenderer\.(send|invoke)\(['"](?!desktop:)/);
  assert.doesNotMatch(source, /require\(['"](?:fs|child_process)['"]\)/);
});

test('uninstaller is discovered relative to the installed executable', () => {
  const dir = fs.mkdtempSync(path.join(root, 'tests', 'uninstall-'));
  try {
    fs.writeFileSync(path.join(dir, 'Uninstall 跑团助手.exe'), '');
    assert.equal(findUninstaller(path.join(dir, '跑团助手.exe')), path.join(dir, 'Uninstall 跑团助手.exe'));
    assert.deepEqual(uninstallArguments(false), ['/S']);
    assert.deepEqual(uninstallArguments(true), ['/S', '--delete-app-data']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('embedded server isolates data and serves create, join, event and poll', async () => {
  const port = await freePort();
  const dir = fs.mkdtempSync(path.join(root, 'tests', 'server-'));
  const child = spawn(process.execPath, [path.join(root, 'src/server/server.js')], {
    env: { ...process.env, PORT: String(port), COC_STORE: path.join(dir, 'rooms.json'), COC_LOG: path.join(dir, 'server.log') },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('server start timeout')), 5000);
      child.stdout.on('data', chunk => {
        if (String(chunk).includes('同步服务器已启动')) { clearTimeout(timer); resolve(); }
      });
      child.on('exit', code => { clearTimeout(timer); reject(new Error('server exited ' + code)); });
    });
    assert.equal((await request(port, '/create', { room: '测试团', password: 'secret' })).ok, true);
    assert.equal((await request(port, '/join', { room: '测试团', password: 'wrong', id: 'pl', role: 'pl' })).error, 'wrong password');
    assert.equal((await request(port, '/join', { room: '测试团', password: 'secret', id: 'pl', role: 'pl' })).ok, true);
    const event = await request(port, '/event', { room: '测试团', from: 'kp', type: 'snapshot', payload: { ok: true } });
    assert.equal(event.ok, true);
    const poll = await request(port, '/poll?room=' + encodeURIComponent('测试团') + '&since=0');
    assert.equal(poll.events.length, 1);
    assert.equal((await request(port, '/shutdown', { force: true })).ok, true);
    await new Promise(resolve => child.once('exit', resolve));
    const stored = JSON.parse(fs.readFileSync(path.join(dir, 'rooms.json'), 'utf8'));
    assert.equal(stored.rooms['测试团'].snapshot.ok, true);
  } finally {
    if (child.exitCode === null) child.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
