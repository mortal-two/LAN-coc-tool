const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawn } = require('node:child_process');
const net = require('node:net');
const { findUninstaller, uninstallArguments } = require('../src/main/uninstall');
const rules = require('../src/renderer/js/rules');
const replay = require('../src/renderer/js/replay');
const mapBoard = require('../src/renderer/js/map-board');
const qrLite = require('../src/renderer/js/qr-lite');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src/renderer/console.html'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'src/renderer/js/console-app.js'), 'utf8');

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

function request(port, route, body, headers = {}) {
  return fetch('http://127.0.0.1:' + port + route, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'text/plain', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  }).then(async response => ({ status: response.status, json: await response.json() }));
}

test('runtime role selects the matching legacy storage prefix and console is modularized', () => {
  const roleSource = fs.readFileSync(path.join(root, 'src/renderer/role.js'), 'utf8');
  for (const role of ['kp', 'pl', 'ob']) {
    const context = { location: { search: '?role=' + role }, window: {}, URLSearchParams };
    vm.runInNewContext(roleSource, context);
    assert.equal(context.window.COC_ROLE, role);
  }
  assert.match(html, /<link rel="stylesheet" href="styles\.css">/);
  assert.match(html, /<script src="js\/rules\.js"><\/script>/);
  assert.match(html, /<script src="js\/qr-lite\.js"><\/script>/);
  assert.match(html, /<script src="js\/map-board\.js"><\/script>/);
  assert.match(html, /<script src="js\/console-app\.js"><\/script>/);
  assert.match(html, /<script src="js\/avatar-ui\.js"><\/script>/);
  assert.match(html, /<script src="js\/board-ui\.js"><\/script>/);
  assert.match(html, /<script src="js\/scenario-tools\.js"><\/script>/);
  assert.match(html, /<script src="js\/ob-ui\.js"><\/script>/);
  assert.match(html, /<script src="js\/map-ui\.js"><\/script>/);
  assert.match(html, /<script src="js\/cloud-ui\.js"><\/script>/);
  assert.match(appJs, /function ls\(suffix\)\{ return "coc_" \+ PKG \+ "_" \+ suffix; \}/);
  assert.doesNotMatch(appJs, /var PKG = "kp"/);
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

test('CoC 7e rules engine fixes Know, Build, Major Wound, firearms DB, 2 bonus/penalty, and opposed rolls', () => {
  const dv = rules.derived({ age: 30, attributes: { str: 50, con: 55, siz: 65, dex: 60, app: 50, int: 75, pow: 60, edu: 80, luck: 50 } });
  assert.equal(dv.know, 80); // Know === EDU (not EDU/5)
  assert.equal(dv.idea, 75);
  assert.equal(dv.hpMax, 12);
  assert.equal(dv.majorWound, 6); // floor(12/2) === 6 (not hardcoded 10)
  assert.deepEqual(rules.dbBuild(25, 30), { db: '-2', build: -2 });
  assert.deepEqual(rules.dbBuild(40, 40), { db: '-1', build: -1 });
  assert.deepEqual(rules.dbBuild(60, 60), { db: '0', build: 0 });
  assert.deepEqual(rules.dbBuild(80, 80), { db: '+1d4', build: 1 });
  assert.deepEqual(rules.dbBuild(90, 90), { db: '+1d6', build: 2 });
  assert.deepEqual(rules.dbBuild(120, 120), { db: '+2d6', build: 3 });

  // Firearm (dbMode: none) must NOT add melee DB; negative DB must floor at 0
  const pistol = rules.rollWeaponDamage('5', '+2d6', 'none', () => 0.99);
  assert.equal(pistol.total, 5);
  assert.equal(pistol.dbAdd, '');
  const weakPunch = rules.rollWeaponDamage('1', '-2', 'full', () => 0);
  assert.equal(weakPunch.total, 0);

  // House vs strict3 vs 7e judge
  assert.equal(rules.judge(60, 4, 'house').crit, true);
  assert.equal(rules.judge(60, 4, '7e').crit, false);
  assert.equal(rules.judge(60, 3, 'strict3').crit, true);
  assert.equal(rules.judge(60, 4, 'strict3').crit, false);
  assert.equal(rules.judge(60, 97, 'strict3').fumble, false);
  assert.equal(rules.judge(60, 98, 'strict3').fumble, true);
  assert.equal(rules.judge(60, 1, '7e').crit, true);
  assert.equal(rules.judge(60, 96, '7e').fumble, false);
  assert.equal(rules.judge(40, 96, '7e').fumble, true);
  assert.equal(rules.judge(60, 100, '7e').fumble, true);

  // House rules: Pulp double HP, growthFloor1, luckRecovery
  const pulpD = rules.derived({ age: 25, attributes: { str: 50, con: 60, siz: 65, dex: 60, int: 70, pow: 65, edu: 80, luck: 55 } }, { pulpHp: true });
  assert.equal(pulpD.hpMax, 25);
  assert.equal(pulpD.majorWound, 12);
  const gNoFloor = rules.rollSkillGrowth(80, () => 0.1, { growthFloor1: false });
  assert.equal(gNoFloor.improved, false);
  const gFloor = rules.rollSkillGrowth(80, () => 0.1, { growthFloor1: true });
  assert.equal(gFloor.improved, true);
  assert.equal(gFloor.floorBonus, true);
  assert.equal(gFloor.after, 81);
  const lRec = rules.rollLuckRecovery(40, () => 0.7);
  assert.equal(lRec.improved, true);
  assert.equal(lRec.after, 48);

  // 2 bonus/penalty dice produce 3 tens dice
  const b2 = rules.rollPercentile('bonus2', () => 0.5);
  assert.equal(b2.tens.length, 3);

  // Opposed roll comparison
  const cmp1 = rules.compareOpposed(
    { name: 'A', target: 60, j: rules.judge(60, 25, '7e') }, // hard
    { name: 'B', target: 80, j: rules.judge(80, 50, '7e') }  // regular
  );
  assert.equal(cmp1.winner, 'a');
  const cmp2 = rules.compareOpposed(
    { name: 'A', target: 60, j: rules.judge(60, 50, '7e') },
    { name: 'B', target: 75, j: rules.judge(75, 60, '7e') }
  );
  assert.equal(cmp2.winner, 'b');

  // Madness & skill growth & random char
  const mad = rules.rollMadness('realtime', () => 0);
  assert.equal(mad.roll, 1);
  assert.equal(mad.durationUnit, '轮');
  const gr = rules.rollSkillGrowth(50, () => 0.8);
  assert.equal(gr.improved, true);
  assert.ok(gr.after > 50);
  const gen = rules.rollCoc7eAttributes(() => 0.5);
  assert.ok(gen.sumNoLuck > 0);
});

test('replay exporter builds standalone HTML and Markdown while respecting KP-only filter', () => {
  const sampleLogs = [
    { id: '2', t: '21:05:00', kind: 'note', byName: 'KP', text: '密室门开了', priv: 0 },
    { id: '1', t: '21:00:00', kind: 'dice', byName: 'KP', text: '私掷侦查', priv: 1 }
  ];
  const htmlNoPriv = replay.buildHtml({ title: '测试模组', logs: sampleLogs, includePriv: false });
  assert.match(htmlNoPriv, /密室门开了/);
  assert.doesNotMatch(htmlNoPriv, /私掷侦查/);
  const mdWithPriv = replay.buildMarkdown({ title: '测试模组', logs: sampleLogs, includePriv: true });
  assert.match(mdWithPriv, /私掷侦查/);
  assert.match(mdWithPriv, /测试模组/);
});

test('map board engine normalizes coordinates, redacts secrets, toggles prop states, and tracks signatures', () => {
  const raw = {
    imgId: 'img_map_1',
    w: 2000,
    h: 1200,
    name: '阿卡姆镇.png',
    fog: { enabled: true, ops: [{ mode: 'reveal', shape: 'rect', x: -0.2, y: 0.1, w: 0.4, h: 0.3 }] },
    pins: [
      { id: 'p_pc', kind: 'pc', refId: 'inv1', x: 1.5, y: 0.4, label: '', kpNote: '秘密监视中' },
      { id: 'p_npc_pub', kind: 'npc', refId: 'n_pub', x: 0.3, y: 0.3, kpNote: '其实带了枪' },
      { id: 'p_npc_sec', kind: 'npc', refId: 'n_sec', x: 0.4, y: 0.4 },
      { id: 'p_clue_pub', kind: 'clue', refId: 'c_pub', x: 0.2, y: 0.2 },
      { id: 'p_clue_sec', kind: 'clue', refId: 'c_sec', x: 0.25, y: 0.25 },
      { id: 'p_loc_pub', kind: 'loc', refId: 'l_sub', x: 0.6, y: 0.6 },
      { id: 'p_loc_sec', kind: 'loc', refId: 'l_sec', x: 0.7, y: 0.7 },
      { id: 'p_prop_vis', kind: 'prop', icon: '🔒', label: '上锁的门', status: '上锁', x: 0.5, y: 0.5, kpNote: '钥匙在书房', refs: [{ t: 'c', id: 'c_pub', pub: true }, { t: 'c', id: 'c_sec', pub: true }, { t: 'l', id: 'l_sub', pub: false }, { t: 'n', id: 'n_pub', pub: true }, { t: 'n', id: 'n_sec', pub: true }] },
      { id: 'p_prop_hid', kind: 'prop', icon: '⚠️', label: '陷阱', x: 0.55, y: 0.55, hidden: true }
    ],
    overlays: [
      { id: 'ov_hid', name: '书柜后密室', imgId: 'img_sec_1', x: 0.65, y: 0.08, w: 0.18, h: 0.15, revealed: false },
      { id: 'ov_vis', name: '已开暗道', imgId: 'img_sec_2', x: 0.2, y: 0.2, w: 0.12, h: 0.12, revealed: true }
    ]
  };
  const norm = mapBoard.normalizeMap(raw);
  assert.equal(norm.fog.ops[0].x, 0);
  assert.equal(norm.pins[0].x, 1.45);
  assert.equal(norm.overlays.length, 2);

  const redacted = mapBoard.redactMap(raw, {
    invMap: { inv1: { name: '艾伦', dead: true } },
    pubNpcMap: { n_pub: { name: '神父（邪教徒）' } },
    pubClueMap: { c_pub: { title: '血字纸条' } },
    pubLocMap: { l_sub: { name: '旧教堂', hasMap: true } }
  });
  assert.deepEqual(redacted.pins.map(p => p.id), ['p_pc', 'p_npc_pub', 'p_clue_pub', 'p_loc_pub', 'p_prop_vis']);
  assert.deepEqual(redacted.overlays.map(o => o.id), ['ov_vis']);
  assert.equal(redacted.pins[0].dead, true);
  assert.equal(redacted.pins[0].liveName, '艾伦');
  assert.equal(redacted.pins[1].liveName, '神父（邪教徒）');
  assert.equal(redacted.pins[3].hasMap, true);
  assert.deepEqual(redacted.pins[4].refs, [{ t: 'c', id: 'c_pub', pub: true }, { t: 'n', id: 'n_pub', pub: true }]);
  for (const p of redacted.pins) {
    assert.equal('kpNote' in p, false);
    assert.equal('hidden' in p, false);
  }

  // Toggle locked door <-> open door
  const door = Object.assign({}, norm.pins[7]);
  assert.equal(mapBoard.togglePropState(door), true);
  assert.equal(door.icon, '🚪');
  assert.equal(door.status, '已开');
  assert.equal(mapBoard.togglePropState(door), true);
  assert.equal(door.icon, '🔒');

  // Signature changes on pin move or fog update
  const s1 = mapBoard.mapSig(redacted);
  redacted.pins[0].x = 0.25;
  assert.notEqual(mapBoard.mapSig(redacted), s1);

  // Double-click drill-down resolution: enters published sub-maps, alerts PL when not published
  const overworld = { id: 'l_town', parent: null, name: '阿卡姆镇', map: { imgId: 'img_town' } };
  const churchWithMap = { id: 'l_church', parent: 'l_town', name: '旧教堂', map: { imgId: 'img_church' } };
  const hospitalNoMap = { id: 'l_hosp', parent: 'l_town', name: '圣玛丽医院', map: null };
  const plLocs = [overworld, churchWithMap, hospitalNoMap];

  const d1 = mapBoard.resolveDrillTarget({ curLoc: overworld, locations: plLocs, pin: { kind: 'loc', refId: 'l_church', label: '旧教堂' }, isKp: false });
  assert.equal(d1.action, 'enter');
  assert.equal(d1.loc.id, 'l_church');

  const d2 = mapBoard.resolveDrillTarget({ curLoc: overworld, locations: plLocs, pin: { kind: 'loc', refId: 'l_hosp', label: '圣玛丽医院' }, isKp: false });
  assert.equal(d2.action, 'no_map');
  assert.equal(d2.name, '圣玛丽医院');

  // Unrevealed location does not exist in PL locations -> no_map
  const d3 = mapBoard.resolveDrillTarget({ curLoc: overworld, locations: plLocs, pin: { kind: 'loc', refId: 'l_secret_unpub', label: '废弃灯塔' }, isKp: false });
  assert.equal(d3.action, 'no_map');
  assert.equal(d3.name, '废弃灯塔');

  // Prop landmark matching a published sub-location with map enters it; unmatched prop alerts no_map
  const d4 = mapBoard.resolveDrillTarget({ curLoc: overworld, locations: plLocs, pin: { kind: 'prop', label: '旧教堂' }, isKp: false });
  assert.equal(d4.action, 'enter');
  assert.equal(d4.loc.id, 'l_church');

  const d5 = mapBoard.resolveDrillTarget({ curLoc: overworld, locations: plLocs, pin: { kind: 'prop', label: '无内部图木屋' }, isKp: false });
  assert.equal(d5.action, 'no_map');

  // Blank canvas double-click: enters single published child map; alerts no_map if none
  const d6 = mapBoard.resolveDrillTarget({ curLoc: overworld, locations: plLocs, isKp: false });
  assert.equal(d6.action, 'enter');
  assert.equal(d6.loc.id, 'l_church');

  const d7 = mapBoard.resolveDrillTarget({ curLoc: churchWithMap, locations: plLocs, isKp: false });
  assert.equal(d7.action, 'no_map');
  assert.equal(d7.isBlank, true);

  // KP double-clicking a loc pin without a map still switches to that location for importing
  const d8 = mapBoard.resolveDrillTarget({ curLoc: overworld, locations: plLocs, pin: { kind: 'loc', refId: 'l_hosp', label: '圣玛丽医院' }, isKp: true });
  assert.equal(d8.action, 'enter_empty_kp');
  assert.equal(d8.loc.id, 'l_hosp');
});

test('reference cascade collector skips already-public and private refs, handles cycles and NPC locations', () => {
  const sc = {
    locations: [
      {
        id: 'l_pub', name: '旧书店', revealed: true, refs: [],
        map: {
          pins: [
            { id: 'p1', hidden: false, refs: [{ t: 'c', id: 'c_unpub_1', pub: true }, { t: 'c', id: 'c_priv', pub: false }] },
            { id: 'p2', hidden: true, refs: [{ t: 'c', id: 'c_from_hidden_pin', pub: true }] }
          ]
        }
      },
      { id: 'l_sec', name: '地下密室', revealed: false, refs: [{ t: 'c', id: 'c_unpub_2', pub: true }] }
    ],
    clues: [
      { id: 'c_pub', title: '已公开报纸', revealed: true, refs: [{ t: 'c', id: 'c_unpub_3', pub: true }] },
      { id: 'c_unpub_1', title: '未公开日记', revealed: false, refs: [{ t: 'l', id: 'l_sec', pub: true }, { t: 'c', id: 'c_pub', pub: true }] },
      { id: 'c_unpub_2', title: '密室契约', revealed: false, refs: [{ t: 'c', id: 'c_unpub_1', pub: true }, { t: 'n', id: 'n_unpub', pub: true }] },
      { id: 'c_unpub_3', title: '无关未公开', revealed: false, refs: [] },
      { id: 'c_priv', title: '仅KP关联线索', revealed: false, refs: [] },
      { id: 'c_from_hidden_pin', title: '隐藏图钉线索', revealed: false, refs: [] }
    ],
    npcs: [
      { id: 'n_pub', name: '店主', appear: [{ loc: 'l_pub', visible: true }], refs: [] },
      { id: 'n_unpub', name: '黑衣人', hrole: '教徒', appear: [{ loc: 'l_sec', visible: false }], refs: [] },
      { id: 'n_noloc', name: '神秘声音', appear: [], refs: [] }
    ]
  };

  // Already-revealed clue or NPC -> returns empty (never re-prompts!)
  assert.deepEqual(mapBoard.collectRefCascade(sc, [{ t: 'c', id: 'c_pub' }]), []);
  assert.deepEqual(mapBoard.collectRefCascade(sc, [{ t: 'n', id: 'n_pub' }]), []);

  // Revealing l_pub collects only visible pin's pub:true ref -> chains c_unpub_1 -> l_sec -> c_unpub_2 -> n_unpub,
  // skipping c_priv (pub:false), c_from_hidden_pin (hidden pin), c_pub (already revealed), c_unpub_3 (behind already-revealed c_pub),
  // and safely terminating despite cycle c_unpub_2 -> c_unpub_1
  const lPubSeeds = mapBoard.itemPublicRefs(sc, 'l', 'l_pub');
  const cascade = mapBoard.collectRefCascade(sc, lPubSeeds, { ctxLocId: 'l_pub', excludeKeys: { 'l:l_pub': true } });
  assert.deepEqual(cascade.map(x => `${x.t}:${x.id}`), ['c:c_unpub_1', 'l:l_sec', 'c:c_unpub_2', 'n:n_unpub']);
  assert.equal(cascade[3].locId, 'l_sec');

  // Unassigned NPC without ctxLocId is flagged needsLoc: true
  const noLocCascade = mapBoard.collectRefCascade(sc, [{ t: 'n', id: 'n_noloc' }]);
  assert.equal(noLocCascade.length, 1);
  assert.equal(noLocCascade[0].needsLoc, true);

  // Unassigned NPC with ctxLocId resolves to ctxLocId and includes ctxLocId if unrevealed
  const withSecLoc = mapBoard.collectRefCascade(sc, [{ t: 'n', id: 'n_noloc', ctxLocId: 'l_sec' }]);
  assert.equal(withSecLoc[0].t, 'l');
  assert.equal(withSecLoc[0].id, 'l_sec');
  assert.equal(withSecLoc.some(x => x.t === 'n' && x.id === 'n_noloc' && x.locId === 'l_sec' && !x.needsLoc), true);
});

test('publish formula plans exact reveals without external cascade and applies formula links', () => {
  const sc = {
    locations: [
      { id: 'l_pub', name: '大厅', revealed: true, refs: [] },
      { id: 'l_in', name: '书房', revealed: false, refs: [{ t: 'c', id: 'c_outside', pub: true }] },
      { id: 'l_out', name: '密室', revealed: false, refs: [] }
    ],
    clues: [
      { id: 'c_in', title: '书房笔记', revealed: false, refs: [{ t: 'c', id: 'c_outside', pub: true }] },
      { id: 'c_already', title: '已公开线索', revealed: true, refs: [] },
      { id: 'c_outside', title: '公式外机密线索', revealed: false, refs: [] }
    ],
    npcs: [
      { id: 'n_in', name: '管家', appear: [{ loc: 'l_in', visible: false }], refs: [] },
      { id: 'n_outloc', name: '密室邪教徒', appear: [{ loc: 'l_out', visible: false }], refs: [] }
    ]
  };

  const formula = {
    id: 'pf_1',
    name: '书房发现',
    items: [
      { t: 'l', id: 'l_in' },
      { t: 'c', id: 'c_in' },
      { t: 'c', id: 'c_already' },
      { t: 'n', id: 'n_in', locId: '' },
      { t: 'n', id: 'n_outloc', locId: '' }
    ],
    links: [
      { fromT: 'l', fromId: 'l_in', toT: 'c', toId: 'c_in', pub: true, bidir: true },
      { fromT: 'c', fromId: 'c_in', toT: 'n', toId: 'n_in', pub: false, bidir: false }
    ]
  };

  // Strict scope: ONLY reveals l_in, c_in, n_in (at l_in), skips c_already, does NOT touch c_outside or l_out!
  // Note: n_outloc has no eligible location of its own, so it falls back to l_in (which IS in the formula)
  // rather than touching l_out (outside the formula)!
  const plan = mapBoard.planPubFormula(sc, formula);
  assert.deepEqual(plan.locsToReveal.map(x => x.id), ['l_in']);
  assert.deepEqual(plan.cluesToReveal.map(x => x.id), ['c_in']);
  assert.deepEqual(plan.npcsToReveal.map(x => `${x.id}@${x.locId}`), ['n_in@l_in', 'n_outloc@l_in']);
  assert.equal(plan.alreadyPublicCount, 1);

  // Formula with ONLY an NPC whose location is unrevealed & NOT in formula -> skips NPC instead of revealing unlisted location
  const planSkip = mapBoard.planPubFormula(sc, {
    items: [{ t: 'n', id: 'n_outloc', locId: 'l_out' }],
    links: []
  });
  assert.equal(planSkip.npcsToReveal.length, 0);
  assert.deepEqual(planSkip.skippedNpcs.map(x => x.id), ['n_outloc']);

  // Apply formula links: creates bidirectional public link + directed private link, idempotent on second run
  const changed1 = mapBoard.applyFormulaLinks(sc, formula);
  assert.equal(changed1, 3);
  assert.equal(sc.locations[1].refs.some(r => r.t === 'c' && r.id === 'c_in' && r.pub === true), true);
  assert.equal(sc.clues[0].refs.some(r => r.t === 'l' && r.id === 'l_in' && r.pub === true), true);
  assert.equal(sc.clues[0].refs.some(r => r.t === 'n' && r.id === 'n_in' && r.pub === false), true);
  assert.equal(mapBoard.applyFormulaLinks(sc, formula), 0);
});

test('scenario health check flags unassigned NPCs, dangling refs/pins, and unrevealed public ref targets', () => {
  const sc = {
    locations: [
      {
        id: 'l1', name: '教堂', revealed: true,
        refs: [{ t: 'c', id: 'c_missing', pub: true }, { t: 'c', id: 'c_sec', pub: true }],
        map: { pins: [{ id: 'p1', kind: 'npc', refId: 'n_deleted', label: '鬼影', hidden: false }] }
      },
      { id: 'l2', name: '墓穴', revealed: false, refs: [] }
    ],
    clues: [{ id: 'c_sec', title: '未公开密信', revealed: false, refs: [] }],
    npcs: [
      { id: 'n1', name: '流浪汉', appear: [], refs: [] },
      { id: 'n2', name: '守墓人', appear: [{ loc: 'l2', visible: false }], refs: [] }
    ],
    pubFormulas: [
      { id: 'pf1', name: '孤立NPC公式', items: [{ t: 'n', id: 'n2' }, { t: 'c', id: 'c_deleted' }], links: [] }
    ]
  };
  const report = mapBoard.auditScenarioHealth(sc);
  assert.equal(report.ok, false);
  const codes = report.issues.map(x => x.code);
  assert.ok(codes.includes('npc_no_loc'));
  assert.ok(codes.includes('dangling_ref'));
  assert.ok(codes.includes('unpub_ref_target'));
  assert.ok(codes.includes('dangling_pin'));
  assert.ok(codes.includes('dangling_formula_item'));
  assert.ok(codes.includes('formula_npc_noloc'));

  const clean = mapBoard.auditScenarioHealth({
    locations: [{ id: 'l1', name: '大厅', revealed: true, refs: [] }],
    clues: [{ id: 'c1', title: '纸条', revealed: true, refs: [{ t: 'l', id: 'l1', pub: true }] }],
    npcs: [{ id: 'n1', name: '管家', appear: [{ loc: 'l1', visible: true }], refs: [] }],
    pubFormulas: []
  });
  assert.equal(clean.ok, true);
  assert.equal(clean.issues.length, 0);
});

test('offline QR generator builds valid ISO matrices, scenario template strips session state, and sibling floors resolve', () => {
  // 1. Offline QR generator (v1..v4)
  const q1 = qrLite.encode('http://10.0.0.1:7788');
  assert.equal(q1.size, 25); // 20 bytes -> Version 2 (25x25)
  // Top-left finder pattern 7x7 outer ring dark & inner white ring
  assert.equal(q1.modules[0][0], 1);
  assert.equal(q1.modules[1][1], 0);
  assert.equal(q1.modules[3][3], 1);
  // Top-right & bottom-left finder centers dark
  assert.equal(q1.modules[3][q1.size - 4], 1);
  assert.equal(q1.modules[q1.size - 4][3], 1);
  // Dark module at (8, size - 8)
  assert.equal(q1.modules[q1.size - 8][8], 1);

  const qLong = qrLite.encode('http://192.168.123.45:7788/?room=arkham-house-of-horrors&mode=pl');
  assert.ok(qLong.version >= 4 && qLong.size >= 33);
  assert.throws(() => qrLite.encode('x'.repeat(200)));

  // 2. Scenario template builder strips all revealed/PC/fog/overlay state and bundles only scenario images
  const imgStore = { img_map: 'data:image/png;base64,MAP', img_clue: 'data:image/png;base64,CLUE', img_pc_note: 'data:image/png;base64,NOTE' };
  const tpl = mapBoard.buildScenarioTemplate({
    title: '鬼屋',
    activeMapLocId: 'l_1f',
    locations: [{
      id: 'l_1f', name: '一楼', revealed: true, visibleTo: ['pl1'], pubAt: 12345,
      imgs: [], refs: [],
      map: {
        imgId: 'img_map', fog: { enabled: true, ops: [{ mode: 'reveal', shape: 'rect', x: 0, y: 0, w: 1, h: 1 }] },
        overlays: [{ id: 'ov1', name: '暗门', imgId: 'img_map', revealed: true }],
        pins: [{ id: 'p_pc', kind: 'pc', refId: 'inv1' }, { id: 'p_prop', kind: 'prop', label: '锁门' }]
      }
    }],
    clues: [{ id: 'c1', title: '日记', revealed: true, visibleTo: ['pl1'], imgs: [{ id: 'img_clue' }], refs: [] }],
    npcs: [{ id: 'n1', name: '房东', hrole: '教徒', hpub: true, appear: [{ loc: 'l_1f', visible: true }], refs: [] }],
    pubFormulas: [{ id: 'pf1', name: '一楼发现', items: [{ t: 'l', id: 'l_1f' }], links: [] }]
  }, id => imgStore[id] || '');
  assert.equal(tpl.__type, 'coc-scenario-template');
  assert.equal(tpl.scenario.activeMapLocId, null);
  assert.equal(tpl.scenario.locations[0].revealed, false);
  assert.deepEqual(tpl.scenario.locations[0].visibleTo, []);
  assert.deepEqual(tpl.scenario.locations[0].map.fog.ops, []);
  assert.equal(tpl.scenario.locations[0].map.fog.enabled, true);
  assert.equal(tpl.scenario.locations[0].map.overlays[0].revealed, false);
  assert.deepEqual(tpl.scenario.locations[0].map.pins.map(p => p.id), ['p_prop']);
  assert.equal(tpl.scenario.clues[0].revealed, false);
  assert.equal(tpl.scenario.npcs[0].hpub, false);
  assert.equal(tpl.scenario.npcs[0].appear[0].visible, false);
  assert.equal(tpl.scenario.pubFormulas.length, 1);
  assert.deepEqual(Object.keys(tpl.imgs).sort(), ['img_clue', 'img_map']);

  // 3. Same-floor sibling & multi-floor children switcher
  const manor = { id: 'manor', parent: null, name: '老宅', map: { imgId: 'm0' } };
  const f1 = { id: 'f1', parent: 'manor', name: '1F 一楼', map: { imgId: 'm1' } };
  const f2 = { id: 'f2', parent: 'manor', name: '2F 二楼', map: { imgId: 'm2' } };
  const b1 = { id: 'b1', parent: 'manor', name: 'B1 地下室', map: null };
  const locs = [manor, f1, f2, b1];

  const plSibs = mapBoard.resolveSiblingFloors(f1, locs, false);
  assert.equal(plSibs.mode, 'siblings');
  assert.deepEqual(plSibs.floors.map(x => x.id), ['f1', 'f2']);

  const kpSibs = mapBoard.resolveSiblingFloors(f1, locs, true);
  assert.equal(kpSibs.mode, 'siblings');
  assert.deepEqual(kpSibs.floors.map(x => x.id), ['f1', 'f2', 'b1']);

  const manorKids = mapBoard.resolveSiblingFloors(manor, locs, false);
  assert.equal(manorKids.mode, 'children');
  assert.deepEqual(manorKids.floors.map(x => x.id), ['f1', 'f2']);
});

test('embedded server enforces tokens, streams SSE, isolates private views/whispers, serves audio & web client', async () => {
  const port = await freePort();
  const dir = fs.mkdtempSync(path.join(root, 'tests', 'server-'));
  const child = spawn(process.execPath, [path.join(root, 'src/server/server.js')], {
    env: {
      ...process.env,
      PORT: String(port),
      COC_MANAGED: '1',
      COC_STORE: path.join(dir, 'rooms.json'),
      COC_LOG: path.join(dir, 'server.log')
    },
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

    // Static mobile/tablet web client serving + path traversal protection
    const webHome = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(webHome.status, 200);
    assert.match(await webHome.text(), /手机\/平板快捷进房/);
    const webConsole = await fetch(`http://127.0.0.1:${port}/console.html`);
    assert.equal(webConsole.status, 200);
    const webBlocked = await fetch(`http://127.0.0.1:${port}/launcher.html`);
    assert.equal(webBlocked.status, 404);
    const webTraversal = await fetch(`http://127.0.0.1:${port}/..%2Fmain%2Fmain.js`);
    assert.equal(webTraversal.status, 404);

    // Bundled COC-MAP Studio served locally under /map-studio/ with trailing-slash redirect
    const studioRedir = await fetch(`http://127.0.0.1:${port}/map-studio`, { redirect: 'manual' });
    assert.equal(studioRedir.status, 302);
    assert.equal(studioRedir.headers.get('location'), '/map-studio/');
    const studioHome = await fetch(`http://127.0.0.1:${port}/map-studio/`);
    assert.equal(studioHome.status, 200);
    assert.match(await studioHome.text(), /COC-MAP/i);

    // Create room with password & verify token auth
    const created = await request(port, '/create', { room: '测试团', password: 'secret', id: 'kp1' });
    assert.equal(created.json.ok, true);
    assert.ok(created.json.token);

    assert.equal((await request(port, '/join', { room: '测试团', password: 'wrong', id: 'pl1', role: 'pl' })).json.error, 'wrong password');
    const pl1Join = await request(port, '/join', { room: '测试团', password: 'secret', id: 'pl1', role: 'pl', name: '玩家1' });
    assert.equal(pl1Join.json.ok, true);
    const pl2Join = await request(port, '/join', { room: '测试团', password: 'secret', id: 'pl2', role: 'pl', name: '玩家2' });
    const obJoin = await request(port, '/join', { room: '测试团', password: 'secret', id: 'ob1', role: 'ob', name: '旁观' });

    // Unauthorized poll without token rejected on passworded room
    const unauth = await request(port, '/poll?room=' + encodeURIComponent('测试团') + '&since=0');
    assert.equal(unauth.status, 401);

    // Targeted snapshot privateViews, whisper & defense-in-depth map isolation
    const snap = await request(port, '/event', {
      room: '测试团', from: 'kp1', token: created.json.token, type: 'snapshot',
      payload: {
        ob: true,
        view: {
          activeMapLocId: 'sec_loc',
          locations: [{
            id: 'pub_loc', name: '教堂',
            map: {
              imgId: 'm1', w: 1000, h: 800,
              pins: [
                { id: 'v1', kind: 'prop', label: '门', kpNote: 'KP机密' },
                { id: 'h1', kind: 'prop', label: '暗门', hidden: true }
              ]
            }
          }],
          clues: [{ id: 'pub1', title: '公开线索' }],
          privateViews: { pl1: { clues: [{ id: 'sec1', title: '仅给玩家1的秘密' }], locations: [{ id: 'sec_loc', name: '密室', map: { imgId: 'm2', pins: [] } }] } },
          log: [
            { id: 'l1', text: '公开对话' },
            { id: 'l2', text: '给玩家1的密语', to: 'pl1', by: 'kp1' }
          ]
        }
      }
    });
    assert.equal(snap.json.ok, true);

    const pollPl1 = await request(port, `/poll?room=${encodeURIComponent('测试团')}&since=0&token=${pl1Join.json.token}&id=pl1&role=pl`);
    const pollPl2 = await request(port, `/poll?room=${encodeURIComponent('测试团')}&since=0&token=${pl2Join.json.token}&id=pl2&role=pl`);
    const pollOb = await request(port, `/poll?room=${encodeURIComponent('测试团')}&since=0&token=${obJoin.json.token}&id=ob1&role=ob`);

    assert.equal(pollPl1.json.events[0].payload.view.clues.some(c => c.id === 'sec1'), true);
    assert.equal(pollPl2.json.events[0].payload.view.clues.some(c => c.id === 'sec1'), false);
    assert.equal(pollOb.json.events[0].payload.view.clues.some(c => c.id === 'sec1'), false);
    assert.equal(pollPl1.json.events[0].payload.view.log.length, 2);
    assert.equal(pollPl2.json.events[0].payload.view.log.length, 1);
    assert.equal(pollOb.json.events[0].payload.view.log.length, 1);
    // Server strips hidden pins & kpNote, and hides activeMapLocId from viewers who cannot see that location
    const pubMapPl2 = pollPl2.json.events[0].payload.view.locations[0].map;
    assert.deepEqual(pubMapPl2.pins.map(p => p.id), ['v1']);
    assert.equal('kpNote' in pubMapPl2.pins[0], false);
    assert.equal(pollPl1.json.events[0].payload.view.activeMapLocId, 'sec_loc');
    assert.equal(pollPl2.json.events[0].payload.view.activeMapLocId, null);
    assert.equal(pollOb.json.events[0].payload.view.activeMapLocId, null);

    // Local COC-MAP bridge exposes room locations locally and delivers map_push (with optional pins) ONLY to KP
    const locBridge = await request(port, `/map-bridge/locations?room=${encodeURIComponent('测试团')}`);
    assert.equal(locBridge.json.ok, true);
    assert.equal(locBridge.json.locations.some(l => l.id === 'pub_loc'), true);
    assert.equal(locBridge.json.locations.some(l => l.id === 'sec_loc'), true);

    const mpPush = await request(port, '/map-push', {
      room: '测试团', name: '教堂平面图.png', locId: 'pub_loc', w: 1200, h: 900,
      data: 'data:image/png;base64,iVBORw0KGgo=',
      pins: [{ id: 'cm_op_1', kind: 'prop', x: 0.5, y: 0.5, label: '铜锁门', icon: '🔒', status: '上锁', color: '#d67a5c', hidden: false, kpNote: '困难开锁' }],
      secretAreas: [{ id: 'sec_vault', name: '书柜后密室', x: 0.6, y: 0.1, w: 0.2, h: 0.15, data: 'data:image/png;base64,iVBORw0KGgo=' }],
      replacePins: true
    });
    assert.equal(mpPush.json.ok, true);
    const kpSeesPush = await request(port, `/poll?room=${encodeURIComponent('测试团')}&since=${snap.json.seq}&token=${created.json.token}&id=kp1&role=kp`);
    const plSeesPush = await request(port, `/poll?room=${encodeURIComponent('测试团')}&since=${snap.json.seq}&token=${pl1Join.json.token}&id=pl1&role=pl`);
    const pushEv = kpSeesPush.json.events.find(e => e.type === 'map_push');
    assert.ok(pushEv);
    assert.equal(pushEv.payload.pins.length, 1);
    assert.equal(pushEv.payload.secretAreas.length, 1);
    assert.equal(pushEv.payload.replacePins, true);
    assert.equal(plSeesPush.json.events.some(e => e.type === 'map_push'), false);

    // Multi-floor batch push & overworld childLocations reverse sync stay KP-only
    const batchPush = await request(port, '/map-push', {
      room: '测试团',
      locId: '__new__',
      name: '科比特老宅',
      w: 1600,
      h: 1000,
      batchFloors: [
        { floorId: 'f1', floorName: '1F', name: '1F.png', w: 1600, h: 1000, data: 'data:image/png;base64,AA==', pins: [], secretAreas: [], isActive: true },
        { floorId: 'f2', floorName: '2F', name: '2F.png', w: 1600, h: 1000, data: 'data:image/png;base64,BB==', pins: [], secretAreas: [] }
      ],
      childLocations: [
        { id: 'cm_loc_1', name: '海崖灯塔', desc: '旧灯塔', revealed: true, x: 0.3, y: 0.4 },
        { id: 'cm_loc_2', name: '暗礁神殿', desc: '机密', revealed: false, x: 0.8, y: 0.7, secretGroup: '暗礁神殿' }
      ],
      snapZones: [
        { id: 'z_study', name: '主人书房', kind: 'room', shape: 'rect', x: 0.35, y: 0.16, w: 0.3, h: 0.36, cx: 0.5, cy: 0.34 }
      ]
    });
    assert.equal(batchPush.json.ok, true);
    assert.equal(batchPush.json.floors, 2);
    assert.equal(batchPush.json.childLocations, 2);
    const kpSeesBatch = await request(port, `/poll?room=${encodeURIComponent('测试团')}&since=${mpPush.json.seq}&token=${created.json.token}&id=kp1&role=kp`);
    const batchEv = kpSeesBatch.json.events.find(e => e.type === 'map_push');
    assert.ok(batchEv);
    assert.equal(batchEv.payload.batchFloors.length, 2);
    assert.equal(batchEv.payload.childLocations.length, 2);
    assert.equal(batchEv.payload.childLocations[1].revealed, false);
    assert.equal(batchEv.payload.snapZones.length, 1);
    assert.equal(batchEv.payload.snapZones[0].name, '主人书房');

    // Whisper chat & targeted whisper audio events filtered per recipient
    await request(port, '/event', {
      room: '测试团', from: 'kp1', to: 'pl1', token: created.json.token, type: 'chat',
      payload: { id: 'w1', from: 'kp1', to: 'pl1', text: '私聊内容' }
    });
    await request(port, '/event', {
      room: '测试团', from: 'kp1', to: 'pl1', token: created.json.token, type: 'audio',
      payload: { act: 'builtin', id: 'whisper', auto: true }
    });
    const chatPl1 = await request(port, `/poll?room=${encodeURIComponent('测试团')}&since=${snap.json.seq}&token=${pl1Join.json.token}&id=pl1&role=pl`);
    const chatPl2 = await request(port, `/poll?room=${encodeURIComponent('测试团')}&since=${snap.json.seq}&token=${pl2Join.json.token}&id=pl2&role=pl`);
    const chatOb = await request(port, `/poll?room=${encodeURIComponent('测试团')}&since=${snap.json.seq}&token=${obJoin.json.token}&id=ob1&role=ob`);
    assert.equal(chatPl1.json.events.length, 2);
    assert.equal(chatPl1.json.events.some(e => e.type === 'audio' && e.payload.id === 'whisper'), true);
    assert.equal(chatPl2.json.events.length, 0);
    assert.equal(chatOb.json.events.length, 0);

    // Device migration code (create -> claim normalized -> invalid code rejected)
    const sampleBundle = {
      __type: 'coc-pl-profile',
      v: 1,
      netId: 'n_origin_pc',
      chatName: '艾伦',
      netName: '艾伦',
      room: '测试团',
      note: { text: '记得查祭坛', imgs: [], at: 123 }
    };
    const migCreate = await request(port, '/migrate/create', { bundle: sampleBundle });
    assert.equal(migCreate.json.ok, true);
    assert.equal(migCreate.json.code.length, 6);
    const prettyCode = migCreate.json.code.slice(0, 3).toLowerCase() + '-' + migCreate.json.code.slice(3);
    const migClaim = await request(port, '/migrate/claim', { code: prettyCode });
    assert.equal(migClaim.json.ok, true);
    assert.equal(migClaim.json.bundle.netId, 'n_origin_pc');
    assert.equal(migClaim.json.bundle.note.text, '记得查祭坛');
    const migBad = await request(port, '/migrate/claim', { code: 'ZZZZZZ' });
    assert.equal(migBad.status, 404);

    // Persistent player profile cloud vault (survives KP IP/port change & Safari eviction)
    const pSave = await request(port, '/profile/save', { account: '艾伦', pin: '2468', bundle: sampleBundle });
    assert.equal(pSave.json.ok, true);
    const pWrong = await request(port, '/profile/load', { account: '艾伦', pin: '0000' });
    assert.equal(pWrong.status, 401);
    const pLoad = await request(port, '/profile/load', { account: '艾伦', pin: '2468' });
    assert.equal(pLoad.json.ok, true);
    assert.equal(pLoad.json.bundle.netId, 'n_origin_pc');

    // Audio upload & stream
    const au = await request(port, '/audio', {
      room: '测试团', from: 'kp1', token: created.json.token, id: 'track1', name: 'rain.mp3', mime: 'audio/mpeg',
      data: Buffer.from('FAKEAUDIO').toString('base64')
    });
    assert.equal(au.json.ok, true);
    const auGet = await fetch(`http://127.0.0.1:${port}/audio/track1?token=${pl1Join.json.token}`);
    assert.equal(auGet.status, 200);
    assert.equal(await auGet.text(), 'FAKEAUDIO');

    // Tunnel / reverse-proxy hardening: forwarded requests arriving via localhost MUST be blocked from local-only endpoints
    const proxiedShutdown = await request(port, '/shutdown', { force: true }, { 'X-Forwarded-For': '203.0.113.5' });
    assert.equal(proxiedShutdown.status, 403);
    const proxiedBridge = await request(port, '/map-bridge/locations', undefined, { 'X-Forwarded-For': '203.0.113.5' });
    assert.equal(proxiedBridge.status, 403);
    const proxiedStudio = await fetch(`http://127.0.0.1:${port}/map-studio/`, { headers: { 'X-Forwarded-For': '203.0.113.5' } });
    assert.equal(proxiedStudio.status, 403);
    // While normal player endpoints (/rooms) STILL work seamlessly through a public tunnel!
    const proxiedRooms = await request(port, '/rooms', undefined, { 'X-Forwarded-For': '203.0.113.5' });
    assert.equal(proxiedRooms.status, 200);
    assert.equal(proxiedRooms.json.ok, true);

    // Shutdown & persistence check (map_push must NOT bloat rooms.json; profiles.json persists with hashed PIN)
    assert.equal((await request(port, '/shutdown', { force: true })).json.ok, true);
    await new Promise(resolve => child.once('exit', resolve));
    const stored = JSON.parse(fs.readFileSync(path.join(dir, 'rooms.json'), 'utf8'));
    assert.equal(stored.rooms['测试团'].snapshot.ob, true);
    assert.equal(stored.rooms['测试团'].events.some(e => e.type === 'map_push'), false);
    const profilesStored = JSON.parse(fs.readFileSync(path.join(dir, 'coc_profiles.json'), 'utf8'));
    assert.equal(profilesStored.accounts['艾伦'].bundle.netId, 'n_origin_pc');
    assert.equal(profilesStored.accounts['艾伦'].hash.includes('2468'), false);
  } finally {
    if (child.exitCode === null) child.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('embedded server plugin host mounts valid LAN-coc-tool plugins and lists them on /plugins', async () => {
  const port = await freePort();
  const dir = fs.mkdtempSync(path.join(root, 'tests', 'plughost-'));
  const plugDir = path.join(dir, 'demo-plug');
  fs.mkdirSync(plugDir, { recursive: true });
  fs.writeFileSync(path.join(plugDir, 'plugin.json'), JSON.stringify({
    id: 'demo-plug',
    name: '测试插件',
    version: '0.1.0',
    requiresHost: 'LAN-coc-tool',
    entry: 'index.mjs'
  }), 'utf8');
  fs.writeFileSync(path.join(plugDir, 'index.mjs'), [
    'export function mountPlugin(hostApi) {',
    '  if (hostApi.hostId !== "LAN-coc-tool") throw new Error("bad host");',
    '  hostApi.registerHttpHandler((req, res, { subPath }) => {',
    '    res.writeHead(200, { "Content-Type": "application/json" });',
    '    res.end(JSON.stringify({ ok: true, hostId: hostApi.hostId, subPath, rooms: hostApi.getHostRooms() }));',
    '  });',
    '}'
  ].join('\n'), 'utf8');

  const child = spawn(process.execPath, [path.join(root, 'src/server/server.js')], {
    env: {
      ...process.env,
      PORT: String(port),
      COC_MANAGED: '1',
      COC_STORE: path.join(dir, 'rooms.json'),
      COC_LOG: path.join(dir, 'server.log'),
      COC_EXTRA_PLUGINS: plugDir,
      COC_PLUGINS_DATA_DIR: path.join(dir, 'pdata')
    },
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

    const listRes = await fetch(`http://127.0.0.1:${port}/plugins`).then(r => r.json());
    assert.equal(listRes.ok, true);
    assert.equal(listRes.plugins.length, 1);
    assert.equal(listRes.plugins[0].id, 'demo-plug');

    const plugRes = await fetch(`http://127.0.0.1:${port}/plugins/demo-plug/ping`).then(r => r.json());
    assert.equal(plugRes.ok, true);
    assert.equal(plugRes.hostId, 'LAN-coc-tool');
    assert.equal(plugRes.subPath, '/ping');

    await request(port, '/shutdown', { force: true });
    await new Promise(resolve => child.once('exit', resolve));
  } finally {
    if (child.exitCode === null) child.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('soundboard manages optional auto-SFX rules, PL log classification, and 1-to-1 per-track loop flags', () => {
  const audio = require(path.join(root, 'src', 'renderer', 'js', 'soundboard.js'));

  const def = audio.normalizeAutoSfx(null);
  assert.equal(def.enabled, false);
  assert.equal(def.rules.dice, true);
  assert.equal(def.rules.san, true);
  assert.equal(def.rules.heartbeat, true);
  assert.equal(def.rules.thunder, true);
  assert.equal(def.rules.whisper, true);
  assert.equal(def.rules.bell, true);

  const custom = audio.normalizeAutoSfx({ enabled: true, rules: { dice: false, bell: false } });
  assert.equal(custom.enabled, true);
  assert.equal(custom.rules.dice, false);
  assert.equal(custom.rules.bell, false);
  assert.equal(custom.rules.thunder, true);

  // PL log classification for KP auto-SFX (never triggers on dark/private rolls)
  assert.equal(audio.resolveAutoSfxForLog({ kind: 'dice', text: '侦查 掷 45/60 成功' }), 'dice');
  assert.equal(audio.resolveAutoSfxForLog({ kind: 'dice', text: '侦查 掷 99/60 大失败' }), 'thunder');
  assert.equal(audio.resolveAutoSfxForLog({ kind: 'dice', text: '🔒 [暗骰] 掷 1d100 = 99 大失败', priv: 1 }), null);
  assert.equal(audio.resolveAutoSfxForLog({ kind: 'dice', text: '🔒 [暗骰] 掷 1d100 = 50', to: '__kp' }), null);
  assert.equal(audio.resolveAutoSfxForLog({ kind: 'san', text: '艾伦 SAN 检定 80/60 → 失败，扣 6，SAN 60 → 54' }), 'san');
  assert.equal(audio.resolveAutoSfxForLog({ kind: 'san', text: '艾伦 SAN 检定 20/60 → 成功，扣 1，SAN 60 → 59' }), null);
  assert.equal(audio.resolveAutoSfxForLog({ kind: 'san', text: '艾伦 即时疯狂 [1d10=3] 恐惧症' }), 'san');
  assert.equal(audio.resolveAutoSfxForLog({ kind: 'note', text: '普通对话' }), null);

  // 1-to-1 per-track loop toggle: toggling track A never alters track B
  audio.tracks = [
    { id: 't1', name: '雨夜爵士.mp3', loop: false },
    { id: 't2', name: '警报声.wav', loop: false }
  ];
  audio.setTrackLoop('t1', true);
  assert.equal(audio.tracks[0].loop, true);
  assert.equal(audio.tracks[1].loop, false);
  audio.setTrackLoop('t2', true);
  audio.setTrackLoop('t1', false);
  assert.equal(audio.tracks[0].loop, false);
  assert.equal(audio.tracks[1].loop, true);
  audio.removeTrack('t1');
  assert.deepEqual(audio.tracks.map(t => t.id), ['t2']);
  audio.tracks = [];
});

test('avatars support name-image initials/colors, map pin propagation, secret NPC isolation, and scenario template export', () => {
  // Name-image initials & deterministic role palette
  assert.equal(mapBoard.avatarInitials('沈明远'), '沈明');
  assert.equal(mapBoard.avatarInitials('艾伦·韦克菲尔德'), '艾伦');
  assert.equal(mapBoard.avatarInitials('老周（邪教徒）'), '老周');
  assert.equal(mapBoard.avatarInitials('神父拉蒙（已死亡）'), '神父');
  assert.equal(mapBoard.avatarInitials('John Doe'), 'JD');
  assert.equal(mapBoard.avatarInitials('Alex'), 'AL');
  assert.equal(mapBoard.avatarInitials('', 'KP'), 'KP');

  const pcCol = mapBoard.avatarColor('沈明远', 'pc', false);
  const deadCol = mapBoard.avatarColor('沈明远', 'pc', true);
  const npcCol = mapBoard.avatarColor('老周', 'npc', false);
  const kpCol = mapBoard.avatarColor('KP', 'kp', false);
  assert.equal(pcCol.ring, '#6fe3b0');
  assert.equal(deadCol.ring, '#9a95a8');
  assert.equal(npcCol.ring, '#eb857a');
  assert.equal(kpCol.ring, '#f2cf74');
  assert.equal(pcCol.bg, mapBoard.avatarColor('沈明远', 'pc', false).bg);

  // Map redaction propagates avatars ONLY for visible PCs, revealed NPCs, and KP pins
  const map = {
    imgId: 'map_1',
    w: 1000,
    h: 800,
    pins: [
      { id: 'p_pc', kind: 'pc', refId: 'inv1', x: 0.2, y: 0.3 },
      { id: 'p_npc_pub', kind: 'npc', refId: 'n1', x: 0.4, y: 0.5 },
      { id: 'p_npc_sec', kind: 'npc', refId: 'n2', x: 0.6, y: 0.5 },
      { id: 'p_kp', kind: 'kp', refId: '__kp', x: 0.8, y: 0.2 }
    ]
  };
  const redacted = mapBoard.redactMap(map, {
    invMap: { inv1: { name: '沈明远', dead: false, avatar: 'av_pc_1' } },
    pubNpcMap: { n1: { name: '神父', avatar: 'av_npc_1' } },
    kpAvatar: 'av_kp_1',
    kpName: 'KP'
  });
  assert.equal(redacted.pins.length, 3);
  assert.equal(redacted.pins[0].avatar, 'av_pc_1');
  assert.equal(redacted.pins[1].avatar, 'av_npc_1');
  assert.equal(redacted.pins[2].kind, 'kp');
  assert.equal(redacted.pins[2].avatar, 'av_kp_1');
  assert.equal(redacted.pins.some(p => p.refId === 'n2'), false);

  // Pure scenario template includes NPC avatar image bytes
  const tpl = mapBoard.buildScenarioTemplate({
    title: '立绘模组',
    locations: [],
    clues: [],
    npcs: [{ id: 'n1', name: '神父', avatar: 'av_npc_1', appear: [{ loc: 'l1', visible: true }] }]
  }, id => (id === 'av_npc_1' ? 'data:image/jpeg;base64,AAA' : ''));
  assert.equal(tpl.imgs.av_npc_1, 'data:image/jpeg;base64,AAA');
});

test('infinite deduction board supports unbounded coordinates, red-string links, orphan pruning, fit view, and ambience/WAV helpers', () => {
  const boardMod = require(path.join(root, 'src', 'renderer', 'js', 'board-ui.js'));
  const audio = require(path.join(root, 'src', 'renderer', 'js', 'soundboard.js'));

  // Infinite canvas coordinates (no clamping bounds)
  let b = { cards: [], links: [] };
  b = boardMod.applyBoardOp(b, { act: 'upsert_card', card: { id: 'c1', kind: 'clue', title: '染血怀表', x: -12500, y: 8400 } });
  b = boardMod.applyBoardOp(b, { act: 'upsert_card', card: { id: 'c2', kind: 'npc', title: '老管家', x: 9600, y: -4200 } });
  assert.equal(b.cards[0].x, -12500);
  assert.equal(b.cards[0].y, 8400);
  assert.equal(b.cards[1].x, 9600);
  assert.equal(b.cards[1].y, -4200);

  b = boardMod.applyBoardOp(b, { act: 'move_card', id: 'c1', x: -15000, y: 12000 });
  assert.equal(b.cards[0].x, -15000);
  assert.equal(b.cards[0].y, 12000);

  // Red string linking + Bezier sagging geometry + orphan link cleanup on card deletion
  b = boardMod.applyBoardOp(b, { act: 'upsert_link', link: { id: 'l1', from: 'c1', to: 'c2', label: '真凶？', color: '#e35454' } });
  assert.equal(b.links.length, 1);
  const sp = boardMod.stringPath(b.cards[0], b.cards[1]);
  assert.match(sp.d, /^M -?\d+ -?\d+ Q -?\d+ -?\d+ -?\d+ -?\d+$/);

  const fit = boardMod.computeFitView(b.cards, 800, 500);
  assert.ok(fit.zoom >= 0.25 && fit.zoom <= 1.25);

  b = boardMod.applyBoardOp(b, { act: 'del_card', id: 'c1' });
  assert.equal(b.cards.length, 1);
  assert.equal(b.links.length, 0);

  // Multi-track Cthulhu ambience soundscape & WAV encoder
  assert.equal(audio.AMBIENCE_TRACKS.length, 6);
  assert.equal(audio.AMBIENCE_PRESETS.length, 5);
  assert.equal(audio.VOICE_FILTERS.length, 3);
  const norm = audio.normalizeAmbienceLevels({ rain: 1.5, fire: -0.2, clock: 0.45 });
  assert.equal(norm.rain, 1);
  assert.equal(norm.fire, 0);
  assert.equal(norm.clock, 0.45);
  assert.equal(norm.drone, 0);

  const wav = audio.encodeWavBytes(new Float32Array([0, 0.5, -0.5, 0]), 22050);
  assert.equal(Buffer.from(wav.subarray(0, 4)).toString('ascii'), 'RIFF');
  assert.equal(Buffer.from(wav.subarray(8, 12)).toString('ascii'), 'WAVE');
  assert.equal(wav.length, 44 + 4 * 2);
});

test('map tokens spawn in off-map staging tray and share KP/PL move & lock permissions for PC tokens', () => {
  const p1 = mapBoard.nextOffMapPos([]);
  assert.ok(p1.x > 1.0, 'new pin spawns outside right edge of map');
  const p2 = mapBoard.nextOffMapPos([{ x: p1.x, y: p1.y }]);
  assert.ok(p2.x > 1.0);
  assert.notEqual(`${p1.x},${p1.y}`, `${p2.x},${p2.y}`);

  // Off-map coordinates & locked state survive normalizeMap & redactMap
  const m = mapBoard.normalizeMap({
    imgId: 'm1', w: 1000, h: 800,
    pins: [
      { id: 'pc1', kind: 'pc', refId: 'inv1', x: 1.075, y: 0.11, locked: true },
      { id: 'npc1', kind: 'npc', refId: 'n1', x: 0.5, y: 0.5, locked: false }
    ]
  });
  assert.equal(m.pins[0].x, 1.075);
  assert.equal(m.pins[0].locked, true);

  const red = mapBoard.redactMap(m, {
    invMap: { inv1: { name: '沈明远', dead: false } },
    pubNpcMap: { n1: { name: '神父' } }
  });
  assert.equal(red.pins[0].locked, true);
  assert.equal(red.pins[1].locked, false);

  const unlockedPc = { id: 'pc1', kind: 'pc', locked: false };
  const lockedPc = { id: 'pc1', kind: 'pc', locked: true };
  const unlockedNpc = { id: 'npc1', kind: 'npc', locked: false };
  const lockedNpc = { id: 'npc1', kind: 'npc', locked: true };

  // Unlocked PC: both KP and PL can drag; OB cannot
  assert.equal(mapBoard.canDragPin(unlockedPc, { isKp: true, canAct: true }), true);
  assert.equal(mapBoard.canDragPin(unlockedPc, { isKp: false, canAct: true }), true);
  assert.equal(mapBoard.canDragPin(unlockedPc, { isKp: false, canAct: false }), false);

  // Locked PC: nobody can drag until unlocked, but BOTH KP and PL can lock/unlock
  assert.equal(mapBoard.canDragPin(lockedPc, { isKp: true, canAct: true }), false);
  assert.equal(mapBoard.canDragPin(lockedPc, { isKp: false, canAct: true }), false);
  assert.equal(mapBoard.canToggleLockPin(lockedPc, { isKp: true, canAct: true }), true);
  assert.equal(mapBoard.canToggleLockPin(lockedPc, { isKp: false, canAct: true }), true);
  assert.equal(mapBoard.canToggleLockPin(lockedPc, { isKp: false, canAct: false }), false);

  // NPC/prop pins: only KP can drag and lock/unlock
  assert.equal(mapBoard.canDragPin(unlockedNpc, { isKp: true, canAct: true }), true);
  assert.equal(mapBoard.canDragPin(unlockedNpc, { isKp: false, canAct: true }), false);
  assert.equal(mapBoard.canDragPin(lockedNpc, { isKp: true, canAct: true }), false);
  assert.equal(mapBoard.canToggleLockPin(unlockedNpc, { isKp: true, canAct: true }), true);
  assert.equal(mapBoard.canToggleLockPin(unlockedNpc, { isKp: false, canAct: true }), false);

  // Auto-sync PC tokens on card upload/add (spawns in off-map tray) & card delete (removes from all maps)
  const locs = [
    { id: 'l1', name: '大厅', map: { imgId: 'img1', pins: [{ id: 'n_stay', kind: 'npc', refId: 'npc1', x: 0.4, y: 0.5 }] } },
    { id: 'l2', name: '地下室', map: { imgId: 'img2', pins: [] } },
    { id: 'l3', name: '无图地点', map: null }
  ];
  const added1 = mapBoard.ensurePcPinsInTray(locs, ['invA', 'invB']);
  assert.equal(added1, 4); // 2 investigators x 2 mapped locations
  assert.equal(locs[0].map.pins.filter(p => p.kind === 'pc').length, 2);
  assert.equal(locs[1].map.pins.filter(p => p.kind === 'pc').length, 2);
  assert.ok(locs[0].map.pins.filter(p => p.kind === 'pc').every(p => p.x > 1.0 && p.locked === false));
  // Idempotent: re-syncing existing PC cards does not duplicate pins
  assert.equal(mapBoard.ensurePcPinsInTray(locs, ['invA']), 0);
  // Deleting invA removes invA tokens from every map while preserving invB and NPC pins
  const removed = mapBoard.removePcPins(locs, ['invA']);
  assert.equal(removed.length, 2);
  assert.deepEqual(locs[0].map.pins.map(p => p.refId), ['npc1', 'invB']);
  assert.deepEqual(locs[1].map.pins.map(p => p.refId), ['invB']);
});

test('tokens auto-snap to rooms/items/landmarks without overlapping, record live location name, and redact secret zones', () => {
  const map = mapBoard.normalizeMap({
    imgId: 'm_manor',
    w: 1600,
    h: 1000,
    overlays: [{ id: 'ov_sec', name: '书柜后密室', imgId: 'img_sec', x: 0.65, y: 0.08, w: 0.16, h: 0.14, revealed: false }],
    snapZones: [
      { id: 'z_study', name: '主人书房', kind: 'room', shape: 'rect', x: 0.35, y: 0.16, w: 0.30, h: 0.36, cx: 0.50, cy: 0.34 },
      { id: 'z_desk', name: '红木书桌', kind: 'object', shape: 'rect', x: 0.46, y: 0.27, w: 0.08, h: 0.07, cx: 0.50, cy: 0.305 },
      { id: 'z_secret', name: '书柜后密室', kind: 'room', shape: 'rect', x: 0.65, y: 0.08, w: 0.16, h: 0.14, cx: 0.73, cy: 0.15, secretGroup: '书柜后密室' }
    ],
    pins: [
      { id: 'pc1', kind: 'pc', refId: 'i1', x: 1.075, y: 0.11 },
      { id: 'pc2', kind: 'pc', refId: 'i2', x: 1.155, y: 0.11 },
      { id: 'pc3', kind: 'pc', refId: 'i3', x: 1.075, y: 0.24 },
      { id: 'pc4', kind: 'pc', refId: 'i4', x: 1.155, y: 0.24 }
    ]
  });

  // 1. Dropping pc1 directly onto the desk inside the study composes "主人书房 · 红木书桌"
  const r1 = mapBoard.resolveTokenSnap(map, map.pins[0], 0.50, 0.305, { isKp: false });
  assert.equal(r1.snapped, true);
  assert.equal(r1.zoneName, '主人书房 · 红木书桌');
  map.pins[0].x = r1.x; map.pins[0].y = r1.y; map.pins[0].zoneId = r1.zoneId; map.pins[0].zoneName = r1.zoneName;

  // 2. Dropping pc2, pc3, pc4 at the EXACT same point inside the study spreads them without ANY overlap!
  const placed = [map.pins[0]];
  for (let i = 1; i < 4; i++) {
    const res = mapBoard.resolveTokenSnap(map, map.pins[i], 0.50, 0.305, { isKp: false });
    assert.equal(res.snapped, true);
    assert.ok(res.zoneName.includes('红木书桌'));
    for (const prev of placed) {
      const dist = Math.hypot((res.x - prev.x) * 1600, (res.y - prev.y) * 1000);
      assert.ok(dist >= 36, `tokens ${map.pins[i].id} and ${prev.id} overlapped (dist=${dist.toFixed(1)}px)`);
    }
    map.pins[i].x = res.x; map.pins[i].y = res.y; map.pins[i].zoneId = res.zoneId; map.pins[i].zoneName = res.zoneName;
    placed.push(map.pins[i]);
  }

  // 3. PL cannot snap into unrevealed secret zone; KP can, and redactMap hides secret zone & zoneName from PL
  const plSecretTry = mapBoard.resolveTokenSnap(map, map.pins[0], 0.73, 0.15, { isKp: false });
  assert.equal(plSecretTry.snapped, false);
  const kpSecretTry = mapBoard.resolveTokenSnap(map, map.pins[0], 0.73, 0.15, { isKp: true });
  assert.equal(kpSecretTry.snapped, true);
  assert.equal(kpSecretTry.zoneName, '书柜后密室');
  map.pins[0].x = kpSecretTry.x; map.pins[0].y = kpSecretTry.y; map.pins[0].zoneId = kpSecretTry.zoneId; map.pins[0].zoneName = kpSecretTry.zoneName;

  const redBefore = mapBoard.redactMap(map, { invMap: { i1: { name: '艾伦' }, i2: { name: '玛丽' }, i3: { name: '约翰' }, i4: { name: '露西' } } });
  assert.equal(redBefore.snapZones.some(z => z.id === 'z_secret'), false);
  assert.equal(redBefore.pins.find(p => p.id === 'pc1').zoneName, undefined);
  assert.equal(redBefore.pins.find(p => p.id === 'pc2').zoneName, '主人书房 · 红木书桌');

  // Once KP reveals the secret room overlay, both snapZone and zoneName become visible to PL
  map.overlays[0].revealed = true;
  const redAfter = mapBoard.redactMap(map, { invMap: { i1: { name: '艾伦' }, i2: { name: '玛丽' }, i3: { name: '约翰' }, i4: { name: '露西' } } });
  assert.equal(redAfter.snapZones.some(z => z.id === 'z_secret'), true);
  assert.equal(redAfter.pins.find(p => p.id === 'pc1').zoneName, '书柜后密室');

  // 4. Dragging back into off-map staging tray clears zoneName
  const backTray = mapBoard.resolveTokenSnap(map, map.pins[1], 1.12, 0.25, { isKp: false });
  assert.equal(backTray.snapped, false);
  assert.equal(backTray.zoneName, '');

  // 5. Alt-drag (skipSnap=true) bypasses zone snapping while still preventing token overlap
  const altFree = mapBoard.resolveTokenSnap(map, map.pins[1], map.pins[2].x, map.pins[2].y, { isKp: false, skipSnap: true });
  assert.equal(altFree.snapped, false);
  assert.equal(altFree.zoneName, '');
  const altDist = Math.hypot((altFree.x - map.pins[2].x) * 1600, (altFree.y - map.pins[2].y) * 1000);
  assert.ok(altDist >= 36, `Alt free placement still avoids overlap (dist=${altDist.toFixed(1)}px)`);

  // 6. Clicking a token's location ("主人书房 · 红木书桌") rolls up everyone in "主人书房"
  const coLoc = mapBoard.findCoLocatedPins(map, 'z_desk', '主人书房 · 红木书桌', { isKp: false });
  assert.equal(coLoc.label, '主人书房');
  assert.equal(coLoc.zone && coLoc.zone.id, 'z_study');
  assert.ok(coLoc.pins.length >= 3, 'finds all co-located investigators in 主人书房');
});

test('side token directory splits KP public/private tokens, hides private from PL, and auto-reconciles non-PC tokens (excluding PC)', () => {
  const locHall = {
    id: 'loc_hall',
    name: '山庄一楼',
    revealed: true,
    map: {
      imgId: 'img_hall',
      w: 1600,
      h: 1000,
      snapZones: [
        { id: 'z_study', name: '书房', kind: 'room', shape: 'rect', x: 0.2, y: 0.2, w: 0.3, h: 0.3, cx: 0.35, cy: 0.35 }
      ],
      pins: [
        { id: 'p_pc_tray', kind: 'pc', refId: 'inv1', x: 1.075, y: 0.11, hidden: false },
        { id: 'p_npc_here', kind: 'npc', refId: 'n_here', x: 1.155, y: 0.11, hidden: false },
        { id: 'p_npc_elsewhere', kind: 'npc', refId: 'n_away', x: 0.35, y: 0.35, zoneId: 'z_study', zoneName: '书房', hidden: false },
        { id: 'p_recalled', kind: 'prop', icon: '🔑', label: '铜钥匙', x: 0.5, y: 0.5, hidden: true }
      ]
    }
  };
  const locStudy = { id: 'loc_study', name: '书房', parent: 'loc_hall', revealed: true };
  const locBasement = {
    id: 'loc_base',
    name: '地下室',
    revealed: false,
    map: {
      imgId: 'img_base',
      w: 1200,
      h: 800,
      pins: [
        { id: 'p_sec_npc', kind: 'npc', refId: 'n_away', x: 0.4, y: 0.4, hidden: false }
      ]
    }
  };
  const scenario = {
    locations: [locHall, locStudy, locBasement],
    npcs: [
      { id: 'n_here', name: '老管家', appear: [{ loc: 'loc_study', visible: true }] },
      { id: 'n_away', name: '神秘教徒', appear: [{ loc: 'loc_base', visible: false }] }
    ],
    clues: []
  };

  // 1. Reconcile non-PC tokens on locHall:
  // - n_here appears in child room '书房' -> auto-snaps from off-map tray onto z_study!
  // - n_away only appears in '地下室' (different map) -> auto-returns to off-map tray & clears zone!
  // - pc (inv1) stays untouched in the off-map tray (PC always requires manual snap!)
  const rec = mapBoard.reconcileMapTokens(locHall, scenario, { isKp: true });
  assert.equal(rec.changed, true);
  assert.deepEqual(rec.snapped, ['p_npc_here']);
  assert.deepEqual(rec.returned, ['p_npc_elsewhere']);

  const pcPin = locHall.map.pins.find(p => p.id === 'p_pc_tray');
  const herePin = locHall.map.pins.find(p => p.id === 'p_npc_here');
  const awayPin = locHall.map.pins.find(p => p.id === 'p_npc_elsewhere');
  assert.ok(pcPin.x > 1.0, 'PC token must NOT auto-snap');
  assert.ok(herePin.x >= 0 && herePin.x <= 1, 'NPC on this map auto-snaps onto map');
  assert.equal(herePin.zoneName, '书房');
  assert.ok(awayPin.x > 1.0, 'NPC not on this map auto-returns to off-map staging tray');
  assert.equal(awayPin.zoneName, undefined);

  // 2. Cross-map directory: KP sees public & private split; PL sees ONLY public tokens on public maps
  const kpMeta = p => {
    if (p.kind === 'npc' && p.refId === 'n_away') return { text: '神秘教徒', hidden: true };
    if (p.kind === 'npc' && p.refId === 'n_here') return { text: '老管家', hidden: false };
    if (p.kind === 'pc') return { text: '沈明远', hidden: !!p.hidden };
    return { text: p.label || '标记', hidden: !!p.hidden };
  };
  const kpDir = mapBoard.collectAllTokensDirectory(scenario.locations, { isKp: true, resolvePinMeta: kpMeta });
  assert.deepEqual(kpDir.publicItems.map(i => i.pinId).sort(), ['p_npc_here', 'p_pc_tray']);
  assert.deepEqual(kpDir.privateItems.map(i => i.pinId).sort(), ['p_npc_elsewhere', 'p_recalled', 'p_sec_npc']);

  const plDir = mapBoard.collectAllTokensDirectory(scenario.locations, { isKp: false, resolvePinMeta: kpMeta });
  assert.deepEqual(plDir.publicItems.map(i => i.pinId).sort(), ['p_npc_here', 'p_pc_tray']);
  assert.equal(plDir.privateItems.length, 0);

  // 3. KP recalls public token (p_npc_here.hidden = true) -> immediately moves to KP private & disappears from PL
  herePin.hidden = true;
  const kpDirAfter = mapBoard.collectAllTokensDirectory(scenario.locations, { isKp: true, resolvePinMeta: kpMeta });
  const plDirAfter = mapBoard.collectAllTokensDirectory(scenario.locations, { isKp: false, resolvePinMeta: kpMeta });
  assert.deepEqual(kpDirAfter.publicItems.map(i => i.pinId), ['p_pc_tray']);
  assert.equal(kpDirAfter.privateItems.some(i => i.pinId === 'p_npc_here'), true);
  assert.deepEqual(plDirAfter.publicItems.map(i => i.pinId), ['p_pc_tray']);
});

test('combat factions resolve colors, tokens group cleanly by room with pcIds for targeted broadcast, and map lives in bottom-left floating drawer', () => {
  // 1. Combat factions
  assert.ok(Array.isArray(mapBoard.COMBAT_FACTIONS) && mapBoard.COMBAT_FACTIONS.length >= 6);
  const fPc = mapBoard.getFactionInfo('', 'pc');
  const fNpc = mapBoard.getFactionInfo('', 'npc');
  const fPur = mapBoard.getFactionInfo('purple', 'pc');
  assert.equal(fPc.key, 'ally');
  assert.equal(fNpc.key, 'enemy');
  assert.equal(fPur.key, 'purple');
  assert.notEqual(fPc.color, fNpc.color);
  assert.notEqual(fPc.color, fPur.color);

  // 2. Room grouping collects investigators per room and respects PL visibility redaction
  const locs = [
    {
      id: 'l1', name: '山庄一楼', revealed: true,
      map: {
        imgId: 'img1',
        pins: [
          { id: 'p1', kind: 'pc', refId: 'inv1', x: 0.3, y: 0.3, zoneId: 'z1', zoneName: '书房', hidden: false },
          { id: 'p2', kind: 'pc', refId: 'inv2', x: 0.35, y: 0.32, zoneId: 'z1', zoneName: '书房', hidden: false },
          { id: 'p3', kind: 'npc', refId: 'n1', x: 0.32, y: 0.34, zoneId: 'z1', zoneName: '书房', hidden: true },
          { id: 'p4', kind: 'pc', refId: 'inv3', x: 1.075, y: 0.11, hidden: false }
        ]
      }
    }
  ];
  const kpGroups = mapBoard.groupTokensByLocation(locs, { isKp: true, curLocId: 'l1' });
  const studyKp = kpGroups.find(g => g.zoneName === '书房');
  assert.ok(studyKp);
  assert.equal(studyKp.items.length, 3);
  assert.deepEqual(studyKp.pcIds, ['inv1', 'inv2']);

  const plGroups = mapBoard.groupTokensByLocation(locs, { isKp: false, curLocId: 'l1' });
  const studyPl = plGroups.find(g => g.zoneName === '书房');
  assert.ok(studyPl);
  assert.equal(studyPl.items.length, 2); // hidden NPC excluded for PL
  assert.deepEqual(studyPl.pcIds, ['inv1', 'inv2']);

  // 3. Console HTML removed standalone map tab and hosts map inside bottom-left floating/drawer window with unified header buttons
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'console.html'), 'utf8');
  assert.equal(html.includes('data-view="map"'), false);
  assert.equal(html.includes('id="mapLauncher"'), true);
  assert.equal(html.includes('id="mapFloatDrawer"'), true);
  assert.equal(html.includes('id="mapFloatBtn"'), true);
  assert.equal(html.includes('id="mapCombatBar"'), true);
  assert.ok(html.indexOf('id="mapFloatBtn"') < html.indexOf('id="mapFloatMaxBtn"') && html.indexOf('id="mapFloatMaxBtn"') < html.indexOf('id="mapFloatX"'));
  assert.ok(html.indexOf('id="boardFloatBtn"') < html.indexOf('id="boardMaxBtn"') && html.indexOf('id="boardMaxBtn"') < html.indexOf('id="boardX"'));
  assert.ok(html.indexOf('id="audioFloatBtn"') < html.indexOf('id="audioX"'));
  assert.ok(html.indexOf('id="modFloatBtn"') < html.indexOf('id="modX"'));
  assert.ok(html.indexOf('id="noteFloatBtn"') < html.indexOf('id="noteX"'));
  assert.ok(html.indexOf('id="chatFloatBtn"') < html.indexOf('id="chatToggle"'));
  assert.equal(html.includes('onclick="switchTab('), false);
});

test('update version check ignores same/older releases and help resolver avoids app.asar paths', () => {
  const os = require('node:os');
  const helpers = require('../src/main/desktop-helpers');

  // 0. Launcher, help viewer & preload wire up in-app opt-in update and themed help window
  const preloadSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload', 'preload.js'), 'utf8');
  const launcherHtml = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'launcher.html'), 'utf8');
  const helpHtml = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'help.html'), 'utf8');
  assert.equal(preloadSrc.includes('downloadUpdate'), true);
  assert.equal(preloadSrc.includes('readHelp'), true);
  assert.equal(preloadSrc.includes('openHelpExternal'), true);
  assert.equal(launcherHtml.includes('id="updatePanel"'), true);
  assert.equal(helpHtml.includes('id="tocList"'), true);
  assert.equal(helpHtml.includes('id="searchInput"'), true);

  // 1. Semver comparison & evaluateUpdateResult
  assert.equal(helpers.isNewerVersion('1.7.0', '1.7.0'), false);
  assert.equal(helpers.isNewerVersion('v1.7.0', '1.7.0'), false);
  assert.equal(helpers.isNewerVersion('1.6.9', '1.7.0'), false);
  assert.equal(helpers.isNewerVersion('1.7.1', '1.7.0'), true);
  assert.equal(helpers.isNewerVersion('1.10.0', '1.7.0'), true);
  assert.equal(helpers.isNewerVersion('2.0.0', '1.9.9'), true);
  assert.equal(helpers.isNewerVersion('1.7.0', '1.7.0-beta.1'), true);
  assert.equal(helpers.isNewerVersion('1.7.0-beta.1', '1.7.0'), false);

  const sameRes = helpers.evaluateUpdateResult({ isUpdateAvailable: false, updateInfo: { version: '1.7.0' } }, '1.7.0');
  assert.equal(sameRes.ok, true);
  assert.equal(sameRes.available, false);
  assert.equal(sameRes.version, '');
  assert.equal(sameRes.currentVersion, '1.7.0');

  const sameWithoutFlag = helpers.evaluateUpdateResult({ updateInfo: { version: '1.7.0' } }, '1.7.0');
  assert.equal(sameWithoutFlag.available, false);
  assert.equal(sameWithoutFlag.version, '');

  const newerRes = helpers.evaluateUpdateResult({ isUpdateAvailable: true, updateInfo: { version: '1.7.1' } }, '1.7.0');
  assert.equal(newerRes.ok, true);
  assert.equal(newerRes.available, true);
  assert.equal(newerRes.version, '1.7.1');

  // 2. Help file resolution: dev mode points to resources/联机使用说明.txt
  const devHelp = helpers.resolveHelpFilePath({
    isPackaged: false,
    rootDir: path.join(__dirname, '..', 'src', 'main')
  });
  assert.equal(fs.existsSync(devHelp), true);
  assert.equal(helpers.isInsideAsar(devHelp), false);

  // 3. Packaged mode prefers real extraResources path and NEVER returns an app.asar path
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'coc-help-test-'));
  try {
    const resDir = path.join(tmpDir, 'resources');
    const asarMain = path.join(resDir, 'app.asar', 'src', 'main');
    const extraHelp = path.join(resDir, '联机使用说明.txt');
    fs.mkdirSync(resDir, { recursive: true });
    fs.writeFileSync(extraHelp, 'help text', 'utf8');

    const pkgDirect = helpers.resolveHelpFilePath({
      isPackaged: true,
      resourcesPath: resDir,
      rootDir: asarMain,
      userDataDir: path.join(tmpDir, 'userdata')
    });
    assert.equal(pkgDirect, extraHelp);
    assert.equal(helpers.isInsideAsar(pkgDirect), false);

    // 4. Fallback: if extraResources file is missing, extracts from bundled asar path into real userData directory
    fs.unlinkSync(extraHelp);
    const fakeAsarHelp = path.join(resDir, 'app.asar', 'resources', '联机使用说明.txt');
    fs.mkdirSync(path.dirname(fakeAsarHelp), { recursive: true });
    fs.writeFileSync(fakeAsarHelp, 'extracted help', 'utf8');

    const userData = path.join(tmpDir, 'userdata');
    const extracted = helpers.resolveHelpFilePath({
      isPackaged: true,
      resourcesPath: resDir,
      rootDir: asarMain,
      userDataDir: userData
    });
    assert.equal(extracted, path.join(userData, '联机使用说明.txt'));
    assert.equal(helpers.isInsideAsar(extracted), false);
    assert.equal(fs.readFileSync(extracted, 'utf8'), 'extracted help');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('built-in CoC 7e catalog provides official weapons & occupations and enforces strict vs free mode', () => {
  const catalog = require('../src/renderer/js/coc-catalog');
  assert.equal(catalog.WEAPON_CATEGORIES.length, 8);
  assert.equal(catalog.WEAPONS.length, 105);
  assert.equal(catalog.OCCUPATIONS.length, 229);

  // Category filtering & weapon lookup
  const pistols = catalog.weaponsByCategory('手枪');
  assert.ok(pistols.length >= 15);
  const unarmed = catalog.findWeaponById('w_unarmed');
  assert.equal(unarmed.expr, '1d3');
  assert.equal(unarmed.dbMode, 'full');

  // Applying a preset keeps player's custom name while syncing official dice & DB
  const bow = catalog.findWeaponByType('弓箭');
  assert.ok(bow);
  assert.equal(bow.expr, '1d6');
  assert.equal(bow.dbMode, 'half');
  const named = catalog.applyWeaponPreset({ id: 'w1', name: '祖传长弓', type: '徒手 / 格斗' }, bow.id);
  assert.equal(named.name, '祖传长弓');
  assert.equal(named.expr, '1d6');
  assert.equal(named.dbMode, 'half');

  // Strict mode overrides tampered dice back to official rulebook values; free mode preserves custom dice
  const tampered = Object.assign({}, named, { expr: '9d10', dbMode: 'full' });
  const strictNorm = catalog.normalizeWeapon(tampered, true);
  assert.equal(strictNorm.expr, '1d6');
  assert.equal(strictNorm.dbMode, 'half');
  const freeNorm = catalog.normalizeWeapon(tampered, false);
  assert.equal(freeNorm.expr, '9d10');
  assert.equal(freeNorm.dbMode, 'full');

  // Official occupation lookup & skill-point formula calculation
  const acc = catalog.findOccupationByName('会计师');
  assert.ok(acc);
  assert.equal(acc.crMin, 30);
  assert.equal(acc.crMax, 70);
  assert.equal(catalog.calcOccPoints(acc.formula, { EDU: 70 }), 280);

  const pi = catalog.findOccupationByName('私家侦探');
  assert.ok(pi);
  assert.equal(catalog.calcOccPoints('教育×2＋外貌或敏捷×2', { EDU: 60, APP: 50, DEX: 75 }), 270);

  // Rules engine defaults strictCatalog to true and normalizes cleanly
  const rules = require('../src/renderer/js/rules');
  assert.equal(rules.normalizeHouseRules({}).strictCatalog, true);
  assert.equal(rules.normalizeHouseRules({ strictCatalog: false }).strictCatalog, false);

  // KP rule-baseline audit reference card generator (non-mutating, flags over-budget/credit/weapon/MOV discrepancies)
  const samplePl = {
    name: '艾伦',
    occupation: '私家侦探',
    age: 45,
    attributes: { str: 60, con: 55, siz: 65, dex: 70, app: 50, int: 65, pow: 60, edu: 75, luck: 55 },
    hp: { cur: 12 },
    mp: { cur: 12 },
    san: { cur: 60 },
    mov: 8, // 45yo has MOV -1 => rule expects 7!
    skills: {
      '侦查 (Spot Hidden)': 85,   // base 25 => +60 (also >=80 warn)
      '信用 (Credit Rating)': 60, // 私家侦探 max is 40 => CR warn
      '闪避 (Dodge)': 55,         // base 35 => +20
      '语言(母语)': 75            // base 75 => +0
    },
    weapons: [
      { id: 'w1', name: '警棍', presetId: 'w_008', cat: '常规武器', type: '小型棍状物(警棍等)', expr: '1d6', dbMode: 'full' },
      { id: 'w2', name: '魔改枪', presetId: 'w_030', cat: '手枪', type: '0.22小口径自动手枪', expr: '5d10', dbMode: 'none' }
    ]
  };
  const audit = catalog.buildAuditReferenceCard(samplePl, {
    defaultSkillMap: { '侦查 (Spot Hidden)': 25, '信用 (Credit Rating)': 0 },
    houseRules: { pulpHp: false }
  });
  assert.equal(audit.occMatched, true);
  assert.equal(audit.occupation.occPoints, 290); // EDU*2 (150) + max(APP,DEX)*2 (140)
  assert.equal(audit.occupation.intPoints, 130);
  assert.equal(audit.occupation.totalBudget, 420);
  assert.equal(audit.occupation.crOk, false);
  assert.equal(audit.skillAudit.spentPoints, 140); // 60 + 60 + 20
  assert.equal(audit.skillAudit.overBudget, false);
  assert.equal(audit.weaponRows[0].exactRule, true);
  assert.equal(audit.weaponRows[1].exactRule, false);
  assert.ok(audit.issues.some(s => s.includes('信用评级')));
  assert.ok(audit.issues.some(s => s.includes('移动力 MOV')));
  assert.ok(audit.issues.some(s => s.includes('魔改枪')));
});

test('server blocks remote role=kp spoofing on /create, /join, /state, and /event snapshot', async () => {
  const os = require('node:os');
  const http = require('node:http');
  const { spawn } = require('node:child_process');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'coc-kp-guard-'));
  const port = 18700 + Math.floor(Math.random() * 800);
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'server', 'server.js')], {
    env: Object.assign({}, process.env, {
      PORT: String(port),
      COC_MANAGED: '1',
      COC_STORE: path.join(tmpDir, 'rooms.json'),
      COC_PROFILES: path.join(tmpDir, 'profiles.json'),
      COC_LOG: path.join(tmpDir, 'server.log')
    }),
    stdio: ['ignore', 'pipe', 'pipe']
  });

  function reqJson(method, urlPath, body, extraHeaders) {
    return new Promise((resolve, reject) => {
      const data = body ? JSON.stringify(body) : '';
      const req = http.request({
        host: '127.0.0.1', port, path: urlPath, method,
        headers: Object.assign({ 'Content-Type': 'application/json' }, extraHeaders || {}, data ? { 'Content-Length': Buffer.byteLength(data) } : {})
      }, res => {
        let out = '';
        res.on('data', c => { out += c; });
        res.on('end', () => {
          let parsed = null;
          try { parsed = JSON.parse(out); } catch (_) {}
          resolve({ status: res.statusCode, body: parsed });
        });
      });
      req.on('error', reject);
      if (data) req.write(data);
      req.end();
    });
  }

  try {
    // Wait until server is ready
    for (let i = 0; i < 40; i++) {
      try {
        const ping = await reqJson('GET', '/rooms');
        if (ping.status === 200) break;
      } catch (_) {}
      await new Promise(r => setTimeout(r, 80));
    }

    // 1. Local KP creates room and publishes snapshot containing a targeted secret clue for pl1
    const cRes = await reqJson('POST', '/create', { room: 'sec', password: 'pw', id: 'kp1' });
    assert.equal(cRes.status, 200);
    const kpTok = cRes.body.token;
    const pub = await reqJson('POST', '/event', {
      room: 'sec', from: 'kp1', role: 'kp', token: kpTok, type: 'snapshot',
      payload: {
        view: {
          clues: [{ id: 'c_pub', title: '公开线索' }],
          privateViews: { pl1: { clues: [{ id: 'c_pl1', title: '仅PL1可见密信' }] } },
          log: [{ id: 'l1', to: 'pl1', by: 'kp1', text: '密语' }]
        }
      }
    });
    assert.equal(pub.status, 200);

    // 2. Remote client trying to /create or /join as KP is blocked with 403
    const remoteHdr = { 'X-Forwarded-For': '203.0.113.42' };
    const badCreate = await reqJson('POST', '/create', { room: 'evil', id: 'x' }, remoteHdr);
    assert.equal(badCreate.status, 403);
    const badJoin = await reqJson('POST', '/join', { room: 'sec', password: 'pw', id: 'attacker', role: 'kp', name: '伪装KP' }, remoteHdr);
    assert.equal(badJoin.status, 403);

    // 3. Remote client joining legitimately as PL gets a PL token, cannot publish snapshot, and cannot see pl1's privateViews
    const pl2Join = await reqJson('POST', '/join', { room: 'sec', password: 'pw', id: 'pl2', role: 'pl', name: '玩家2' }, remoteHdr);
    assert.equal(pl2Join.status, 200);
    assert.equal(pl2Join.body.snapshot.view.privateViews, undefined);
    assert.equal(pl2Join.body.snapshot.view.clues.some(c => c.id === 'c_pl1'), false);
    const badSnap = await reqJson('POST', '/event', {
      room: 'sec', from: 'pl2', role: 'kp', token: pl2Join.body.token, type: 'snapshot', payload: { view: {} }
    }, remoteHdr);
    assert.equal(badSnap.status, 403);

    // 4. Remote client joining as OB sees neither pl1 privateViews nor whispers
    const obJoin = await reqJson('POST', '/join', { room: 'sec', password: 'pw', id: 'ob1', role: 'ob', name: '旁观者' }, remoteHdr);
    assert.equal(obJoin.status, 200);
    assert.equal(obJoin.body.snapshot.view.clues.some(c => c.id === 'c_pl1'), false);
    assert.equal(obJoin.body.snapshot.view.log.length, 0);
  } finally {
    child.kill();
    await new Promise(r => setTimeout(r, 150));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
