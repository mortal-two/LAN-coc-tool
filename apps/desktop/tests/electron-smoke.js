const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const scratch = process.env.COC_DESKTOP_PROFILE || fs.mkdtempSync(path.join(os.tmpdir(), 'coc-desktop-smoke-'));
const shots = fs.mkdtempSync(path.join(os.tmpdir(), 'coc-desktop-shots-'));
const electron = process.env.COC_DESKTOP_EXE || require('electron');
const args = process.env.COC_DESKTOP_EXE ? [] : ['.'];
args.push('--remote-debugging-port=0', '--user-data-dir=' + scratch);
if (process.env.CI) args.push('--disable-gpu');
const child = spawn(electron, args, {
  cwd: root,
  env: { ...process.env, ELECTRON_ENABLE_LOGGING: '1' },
  stdio: ['ignore', 'pipe', 'pipe']
});
let output = '';
child.stdout.on('data', chunk => { output += chunk; });
child.stderr.on('data', chunk => { output += chunk; });

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function endpoint() {
  for (let i = 0; i < 200; i++) {
    const match = output.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);
    if (match) return 'http://127.0.0.1:' + match[1];
    if (child.exitCode !== null) throw new Error('Electron exited: ' + output);
    await sleep(100);
  }
  throw new Error('DevTools endpoint timeout: ' + output);
}
async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception && message.params.exceptionDetails.exception.description || message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args.map(arg => arg.value || arg.description || '').join(' '));
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const next = ++id;
    const timer = setTimeout(() => { pending.delete(next); reject(new Error('CDP timeout: ' + method)); }, 15000);
    pending.set(next, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } });
    socket.send(JSON.stringify({ id: next, method, params }));
  });
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text + ': ' + JSON.stringify(result.exceptionDetails.exception));
    return result.result.value;
  };
  return { send, evaluate, errors, close: () => socket.close() };
}
async function ready(client, selector = '[data-role]') {
  const expression = 'document.readyState === "complete" && location.protocol === "app:" && !!document.querySelector(' + JSON.stringify(selector) + ')';
  for (let i = 0; i < 200; i++) {
    if (await evaluateSafe(client, expression)) return;
    await sleep(100);
  }
  const pageState = await evaluateSafe(client, 'JSON.stringify({url:location.href,title:document.title,body:document.body.className,role:window.COC_ROLE,html:document.documentElement.outerHTML.slice(0,300)})');
  throw new Error('page ready timeout: ' + selector + '; ' + pageState + '; ' + client.errors.join(' | '));
}
async function evaluateSafe(client, expression) {
  try { return await client.evaluate(expression); } catch (_) { return null; }
}

(async () => {
  try {
    const probe = await fetch('http://127.0.0.1:7788/alive', { method: 'POST', body: '{}', signal: AbortSignal.timeout(1000) });
    if (probe.ok) throw new Error('Port 7788 is already serving COC; stop it before running the isolated smoke test');
  } catch (error) {
    if (error.message.includes('Port 7788')) throw error;
  }
  const base = await endpoint();
  const pages = await (await fetch(base + '/json/list')).json();
  const page = pages.find(item => item.type === 'page');
  const client = await connect(page.webSocketDebuggerUrl);
  await client.send('Runtime.enable');
  await client.send('Page.enable');
  await ready(client);
  assert.equal(await client.evaluate('document.title'), '跑团助手');
  assert.equal(await client.evaluate('document.querySelectorAll("[data-role]").length'), 3);
  assert.equal(await client.evaluate('document.getElementById("uninstall").hidden'), !process.env.COC_DESKTOP_EXE);
  assert.equal(await client.evaluate('typeof window.cocDesktop.switchRole'), 'function');
  assert.deepEqual(await client.evaluate('(() => { const img = document.querySelector("header img"); return { complete: img.complete, width: img.naturalWidth, src: img.getAttribute("src") }; })()'), { complete: true, width: 1024, src: 'app-icon.png' });
  await assert.rejects(() => client.evaluate('window.cocDesktop.readModule("C:/Windows/win.ini")'), /请先通过系统文件选择器/);
  const launcher = await client.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(shots, 'launcher.png'), Buffer.from(launcher.data, 'base64'));

  await client.evaluate('document.querySelector("[data-role=kp]").click()');
  await ready(client, 'body.mode-kp');
  assert.equal(await client.evaluate('document.body.classList.contains("mode-kp")'), true);
  assert.equal(await client.evaluate('Object.keys(localStorage).filter(k => k.startsWith("coc_kp_")).length > 0'), true);
  assert.equal(await client.evaluate('Object.keys(localStorage).some(k => k.startsWith("coc_pl_") || k.startsWith("coc_ob_"))'), false);
  const alive = await fetch('http://127.0.0.1:7788/alive', { method: 'POST', body: '{}' }).then(r => r.json());
  assert.equal(alive.ok, true);
  // Smoke-test the bottom-left global floating Map Board on KP side
  await client.evaluate(`(() => {
    document.getElementById('mapLauncher').click();
    app.mapCreateFirstLoc();
    const loc = __coc.state.scenario.locations[0];
    loc.map = { imgId: 'smoke_m1', w: 800, h: 600, name: 'smoke.png', fog: { enabled: true, ops: [] }, pins: [] };
    window.COC_MEDIA.put('kp', __coc.CUR.slug, 'smoke_m1', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
    app.mapAddProp('door_locked');
    app.mapPinToggleProp(loc.map.pins[0].id);
    __coc.renderAll();
  })()`);
  assert.equal(await client.evaluate('__coc.state.scenario.locations[0].map.pins[0].icon'), '🚪');
  // Smoke-test KP owner rebind + targeted clue migration
  assert.equal(await client.evaluate(`(() => {
    __coc.state.investigators.push({ id: 'inv_rb', name: '艾伦', owner: 'pl_old', onstage: 1, attributes: { str:50,con:50,siz:50,dex:50,app:50,int:50,pow:50,edu:50,luck:50 }, hp:{cur:10}, mp:{cur:10}, san:{cur:50}, luck:{cur:50}, skills:{} });
    __coc.state.scenario.clues.push({ id: 'cl_rb', title: '密信', text: '仅旧卡主可见', revealed: false, targets: ['pl_old'] });
    app.applyRebindOwner('inv_rb', 'pl_new');
    const inv = __coc.state.investigators.find(x => x.id === 'inv_rb');
    const cl = __coc.state.scenario.clues.find(x => x.id === 'cl_rb');
    return inv.owner === 'pl_new' && cl.targets.includes('pl_new') && !cl.targets.includes('pl_old');
  })()`), true);
  const kp = await client.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(shots, 'kp.png'), Buffer.from(kp.data, 'base64'));

  await client.evaluate('app.switchRole()');
  await ready(client);
  await client.evaluate('document.querySelector("[data-role=pl]").click()');
  await ready(client, 'body.mode-pl');
  assert.equal(await client.evaluate('document.body.classList.contains("mode-pl")'), true);
  assert.equal(await client.evaluate('Object.keys(localStorage).some(k => k.startsWith("coc_pl_"))'), true);
  // Smoke-test PL profile migration bundle & rebind adoption
  assert.equal(await client.evaluate(`(() => {
    const b = __coc.buildPlProfileBundle();
    b.netId = 'n_migrated_test';
    b.note = { text: '迁移测试笔记', imgs: [], at: Date.now() };
    __coc.applyPlProfileBundle(b);
    __coc.plWasRebound({ invId: 'inv_rb2', oldOwner: 'pl_a', newOwner: 'n_migrated_test', inv: { id: 'inv_rb2', name: '改绑角色', owner: 'n_migrated_test', onstage: 1, attributes: { str:50,con:50,siz:50,dex:50,app:50,int:50,pow:50,edu:50,luck:50 }, hp:{cur:10}, mp:{cur:10}, san:{cur:50}, luck:{cur:50}, skills:{} } });
    return __coc.NET.id === 'n_migrated_test' && __coc.state.myInvId === 'inv_rb2';
  })()`), true);

  await client.evaluate('app.switchRole()');
  await ready(client);
  await client.evaluate('document.querySelector("[data-role=ob]").click()');
  await ready(client, 'body.mode-ob');
  assert.equal(await client.evaluate('document.body.classList.contains("mode-ob")'), true);
  assert.equal(await client.evaluate('document.querySelectorAll(".ob-hide").length > 0'), true);
  assert.equal(await client.evaluate('Object.keys(localStorage).some(k => k.startsWith("coc_ob_"))'), true);
  await client.evaluate('document.getElementById("mapLauncher").click(); app.mapCreateFirstLoc();');
  assert.equal(await client.evaluate('(__coc.state.scenario.locations || []).length'), 0);
  const ob = await client.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(shots, 'ob.png'), Buffer.from(ob.data, 'base64'));
  assert.deepEqual(client.errors, []);
  console.log('Electron smoke OK: launcher, KP/PL/OB, storage isolation, embedded server, screenshots');
  client.close();
})().catch(error => {
  console.error(error.stack);
  console.error(output.slice(-5000));
  process.exitCode = 1;
}).finally(async () => {
  if (child.exitCode === null) {
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill();
  }
  if (child.exitCode === null) await new Promise(resolve => { child.once('exit', resolve); setTimeout(resolve, 3000); });
  if (!process.env.COC_DESKTOP_PROFILE) {
    try { fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (error) { console.warn('Temporary profile cleanup failed: ' + scratch); }
  }
  fs.rmSync(shots, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});
