/* ============================================================
   KP 改绑卡主 · 换设备迁移码 · 浏览器防丢云备份
   Extracted from console-app.js — depends on window.__COC_RT
   ============================================================ */
(function (rt) {
  if (!rt) return;
  var $ = rt.$, esc = rt.esc, app = rt.app, ui = rt.ui, ls = rt.ls,
      save = rt.save, renderAll = rt.renderAll, renderNetPublic = rt.renderNetPublic,
      canAct = rt.canAct, findInv = rt.findInv, invPlain = rt.invPlain,
      logShow = rt.logShow, flashChip = rt.flashChip, netId = rt.netId, netPost = rt.netPost,
      kpSig = rt.kpSig, plSig = rt.plSig, publishSnapshot = rt.publishSnapshot,
      ensureCur = rt.ensureCur, adoptMyInv = rt.adoptMyInv, campKey = rt.campKey,
      findCampBySlug = rt.findCampBySlug, ensureNet = rt.ensureNet, writeCampaignIndex = rt.writeCampaignIndex,
      setCur = rt.setCur, ensureCampaignState = rt.ensureCampaignState,
      encLoad = rt.encLoad, ENC_KEY = rt.ENC_KEY, LS_CHATNAME = rt.LS_CHATNAME, NOTE_KEY = rt.NOTE_KEY,
      noteOk = rt.noteOk, noteImgGet = rt.noteImgGet, noteImgPut = rt.noteImgPut,
      noteRenderImgs = rt.noteRenderImgs, notePaint = rt.notePaint,
      download = rt.download, stamp = rt.stamp, modWhen = rt.modWhen;

var LS_CLOUD_CRED = ls("cloud_cred_v1");
var CLOUD = { account: "", pin: "", enabled: false, explicitOff: false, timer: null, syncing: false, lastSyncAt: 0, lastErr: "" };
var LAST_MIGRATE_CODE = "";

function ownerDisplayName(ownerId) {
  if (!ownerId) return "未绑定";
  var r = rt.NET.roster && rt.NET.roster[ownerId];
  if (r && r.name) return r.name;
  return ownerId.length > 8 ? ownerId.slice(0, 8) : ownerId;
}

app.rebindOwner = function (invId) {
  if (rt.MODE !== "kp") return;
  var inv = findInv(invId); if (!inv) return;
  var modal = $("rebindModal"), body = $("rebindBody");
  if (!modal || !body) return;
  var now = Date.now();
  var pls = Object.keys(rt.NET.roster || {}).filter(function (cid) {
    var r = rt.NET.roster[cid];
    return r && r.role !== "kp" && r.role !== "ob";
  }).map(function (cid) {
    var r = rt.NET.roster[cid];
    var held = rt.state.investigators.filter(function (x) { return x.owner === cid; }).map(function (x) { return invPlain(x); });
    return { id: cid, name: r.name || "未命名玩家", live: (now - (r.ts || 0)) < 15000, held: held, current: cid === inv.owner };
  });

  var listHtml = pls.length ? pls.map(function (p) {
    return '<div class="rebind-item">' +
      '<div class="meta">' +
        '<b>' + (p.live ? "🟢 " : "⚪ ") + esc(p.name) + (p.current ? ' <span class="badge cool">当前卡主</span>' : '') + '</b>' +
        '<span>ID: ' + esc(p.id) + (p.held.length ? (' · 当前持有：' + esc(p.held.join("、"))) : ' · 当前未持有调查员卡') + '</span>' +
      '</div>' +
      (p.current
        ? '<button class="sm ghost" disabled>已绑定</button>'
        : '<button class="sm" onclick="app.applyRebindOwner(\'' + inv.id + '\',\'' + esc(p.id) + '\')">改绑给 TA</button>') +
    '</div>';
  }).join("") : '<div class="empty">当前房间里还没有其他在线玩家。让玩家的新设备先加入本房间，再点「改绑卡主」即可在列表中选择；或在下方直接输入对方的连接 ID。</div>';

  body.innerHTML =
    '<div class="hint" style="margin-top:0">正在为调查员 <b>' + esc(invPlain(inv)) + '</b>（当前卡主：' + esc(ownerDisplayName(inv.owner)) + '）更换操控设备。改绑后新设备立刻接管这张卡的检定、燃运与随身物品编辑权，旧设备自动释放。</div>' +
    '<label class="switch" style="margin:6px 0"><input type="checkbox" id="rebindMigrateTargets" checked>同时把原卡主可见的定向线索 / 地点权限迁移给新卡主</label>' +
    '<div class="rebind-list">' + listHtml + '</div>' +
    '<div class="row" style="margin-top:10px;align-items:flex-end">' +
      '<div style="flex:1"><label>或手动指定目标玩家连接 ID</label><input id="rebindCustomId" placeholder="例如 n8a4f2..."></div>' +
      '<button class="ghost" style="flex:none" onclick="app.applyRebindOwner(\'' + inv.id + '\', ($(\'rebindCustomId\') && $(\'rebindCustomId\').value || \'\').trim())">按 ID 改绑</button>' +
    '</div>';
  modal.style.display = "flex";
};

app.closeRebindModal = function () {
  var modal = $("rebindModal");
  if (modal) modal.style.display = "none";
};

app.applyRebindOwner = function (invId, newOwnerId) {
  if (rt.MODE !== "kp") return;
  var inv = findInv(invId); if (!inv) return;
  newOwnerId = String(newOwnerId || "").trim();
  if (!newOwnerId) { flashChip("请先选择目标玩家或填写连接 ID", true); return; }
  if (newOwnerId === inv.owner) { app.closeRebindModal(); flashChip("这张卡本来就属于该玩家"); return; }
  var oldOwner = inv.owner || "";
  var migrateTargets = !($("rebindMigrateTargets") && !$("rebindMigrateTargets").checked);
  inv.owner = newOwnerId;
  if (migrateTargets && oldOwner) {
    var swapTargets = function (arr) {
      (arr || []).forEach(function (it) {
        if (!it || !Array.isArray(it.targets)) return;
        if (it.targets.indexOf(oldOwner) >= 0) {
          it.targets = it.targets.filter(function (t) { return t !== oldOwner; });
          if (it.targets.indexOf(newOwnerId) < 0) it.targets.push(newOwnerId);
        }
      });
    };
    swapTargets(rt.state.scenario && rt.state.scenario.clues);
    swapTargets(rt.state.scenario && rt.state.scenario.locations);
  }
  save(); renderAll();
  if (rt.NET.online && rt.NET.role === "kp") {
    rt.NET.lastKpSig = kpSig();
    publishSnapshot();
    netPost("/event", {
      room: rt.NET.room, from: rt.NET.id, type: "rebind",
      payload: { invId: inv.id, oldOwner: oldOwner, newOwner: newOwnerId, inv: inv }
    }).catch(function () {});
  }
  logShow("🔄 守密人已将调查员「" + esc(invPlain(inv)) + "」改绑给「" + esc(ownerDisplayName(newOwnerId)) + "」" + (migrateTargets ? "（含定向线索权限）" : ""));
  app.closeRebindModal();
  flashChip("🔄 已将「" + invPlain(inv) + "」改绑给 " + ownerDisplayName(newOwnerId));
};

function plWasRebound(p) {
  if (!p || !p.invId || !canAct()) return;
  var myId = rt.NET.id || netId();
  if (p.newOwner === myId && p.inv) {
    var clone = JSON.parse(JSON.stringify(p.inv));
    clone.owner = myId;
    clone.onstage = 1;
    rt.state.investigators.forEach(function (x) { if (x.id !== clone.id && x.onstage) x.onstage = 0; });
    var idx = -1;
    for (var i = 0; i < rt.state.investigators.length; i++) {
      if (rt.state.investigators[i].id === clone.id) { idx = i; break; }
    }
    if (idx >= 0) rt.state.investigators[idx] = clone; else rt.state.investigators.push(clone);
    rt.state.myInvId = clone.id;
    rt.state.active = clone.id;
    ensureCur(clone);
    save(); renderAll(); renderNetPublic();
    rt.NET.lastPlSig = plSig();
    logShow("🔄 守密人已将调查员「" + esc(invPlain(clone)) + "」改绑给你，现在由你操控。");
    flashChip("🔄 你已接管调查员「" + invPlain(clone) + "」");
    return;
  }
  if (p.oldOwner === myId && p.newOwner !== myId) {
    var cur = findInv(p.invId);
    if (cur) {
      cur.onstage = 0;
      if (p.newOwner) cur.owner = p.newOwner;
    }
    if (rt.state.myInvId === p.invId) rt.state.myInvId = "";
    save(); renderAll(); renderNetPublic();
    rt.NET.lastPlSig = plSig();
    if (cur) logShow("🔄 调查员「" + esc(invPlain(cur)) + "」已被守密人改绑给其他设备，本机切换为只读副本。");
    flashChip("🔄 你的调查员已被改绑给其他设备", true);
  }
}

/* ---- Player Personal Profile Bundle (Migration + Cloud Vault) ---- */
function plApiBase() {
  var b = (rt.NET.base || "").trim();
  if (!b && $("netBasePl")) b = ($("netBasePl").value || "").trim();
  if (!b && !window.cocDesktop && /^https?:$/i.test(location.protocol)) b = location.origin;
  return b.replace(/\/+$/, "");
}

function buildPlProfileBundle() {
  var curSlug = rt.CUR ? rt.CUR.slug : "";
  var statesMap = {};
  (rt.CAMPAIGNS || []).forEach(function (c) {
    if (!c || !c.slug) return;
    var st = null;
    if (rt.CUR && c.slug === rt.CUR.slug) st = rt.state;
    else { try { st = JSON.parse(localStorage.getItem(campKey(c.slug)) || "null"); } catch (e) {} }
    if (!st || typeof st !== "object") return;
    /* Keep player's own cards & essentials compact so bundle fits comfortably across devices */
    var copy = JSON.parse(JSON.stringify(st));
    if (Array.isArray(copy.log) && copy.log.length > 200) copy.log = copy.log.slice(0, 200);
    statesMap[c.slug] = copy;
  });
  var noteImgs = {};
  var noteImgBytes = 0;
  if (rt.NOTE && Array.isArray(rt.NOTE.imgs)) {
    rt.NOTE.imgs.forEach(function (m) {
      if (!m || !m.id) return;
      var d = noteImgGet(m.id);
      if (d && noteImgBytes + d.length <= 4500000) {
        noteImgs[m.id] = d;
        noteImgBytes += d.length;
      }
    });
  }
  var avatarImgs = {};
  var avBytes = 0;
  Object.keys(statesMap).forEach(function (slug) {
    var st = statesMap[slug];
    (st && Array.isArray(st.investigators) ? st.investigators : []).forEach(function (inv) {
      if (!inv || !inv.avatar || avatarImgs[inv.avatar]) return;
      var d = rt.imgGet ? rt.imgGet(inv.avatar) : "";
      if (d && avBytes + d.length <= 2000000) {
        avatarImgs[inv.avatar] = d;
        avBytes += d.length;
      }
    });
  });
  return {
    __type: "coc-pl-profile",
    v: 1,
    savedAt: Date.now(),
    netId: rt.NET.id || netId(),
    chatName: (function () { try { return localStorage.getItem(LS_CHATNAME) || ""; } catch (e) { return ""; } })(),
    netName: ($("netNamePl") && $("netNamePl").value.trim()) || rt.NET.name || "",
    room: rt.NET.room || ($("netRoomPl") && $("netRoomPl").value.trim()) || (rt.CUR && rt.CUR.net && rt.CUR.net.room) || (rt.CUR && rt.CUR.name) || "",
    curSlug: curSlug,
    campaigns: JSON.parse(JSON.stringify(rt.CAMPAIGNS || [])),
    states: statesMap,
    avatarImgs: avatarImgs,
    enc: encLoad(),
    note: { text: (rt.NOTE && rt.NOTE.text) || "", imgs: (rt.NOTE && Array.isArray(rt.NOTE.imgs)) ? rt.NOTE.imgs.slice() : [], at: (rt.NOTE && rt.NOTE.at) || Date.now() },
    noteImgs: noteImgs
  };
}

function applyPlProfileBundle(bundle, opts) {
  opts = opts || {};
  if (!bundle || typeof bundle !== "object" || bundle.__type !== "coc-pl-profile") return false;
  var prevNetId = rt.NET.id || netId();
  if (bundle.netId && typeof bundle.netId === "string") {
    rt.NET.id = bundle.netId;
    try { localStorage.setItem(ls("netid_v1"), bundle.netId); } catch (e) {}
  }
  if (typeof bundle.chatName === "string" && bundle.chatName) {
    try { localStorage.setItem(LS_CHATNAME, bundle.chatName); } catch (e) {}
    if ($("chatName")) $("chatName").value = bundle.chatName;
  }
  if (typeof bundle.netName === "string" && bundle.netName) {
    rt.NET.name = bundle.netName;
    if ($("netNamePl")) $("netNamePl").value = bundle.netName;
  }
  if (bundle.room && $("netRoomPl") && !$("netRoomPl").value.trim()) {
    $("netRoomPl").value = bundle.room;
  }
  if (bundle.avatarImgs && typeof bundle.avatarImgs === "object" && typeof rt.imgPut === "function") {
    Object.keys(bundle.avatarImgs).forEach(function (id) {
      if (bundle.avatarImgs[id]) rt.imgPut(id, bundle.avatarImgs[id]);
    });
  }
  if (bundle.enc && typeof bundle.enc === "object") {
    try { localStorage.setItem(ENC_KEY, JSON.stringify(bundle.enc)); } catch (e) {}
  }
  if (bundle.note && typeof bundle.note === "object" && noteOk()) {
    rt.NOTE.text = String(bundle.note.text || "");
    rt.NOTE.imgs = Array.isArray(bundle.note.imgs) ? bundle.note.imgs.filter(function (m) { return m && m.id; }) : [];
    rt.NOTE.at = +bundle.note.at || Date.now();
    try { localStorage.setItem(NOTE_KEY, JSON.stringify({ text: rt.NOTE.text, imgs: rt.NOTE.imgs, at: rt.NOTE.at })); } catch (e) {}
    if (bundle.noteImgs && typeof bundle.noteImgs === "object") {
      Object.keys(bundle.noteImgs).forEach(function (id) {
        if (bundle.noteImgs[id]) noteImgPut(id, bundle.noteImgs[id]);
      });
    }
    var ta = $("noteText"); if (ta) ta.value = rt.NOTE.text;
    noteRenderImgs(); notePaint();
  }
  if (Array.isArray(bundle.campaigns) && bundle.campaigns.length) {
    bundle.campaigns.forEach(function (c) {
      if (!c || !c.slug) return;
      var ex = findCampBySlug(c.slug);
      if (!ex) rt.CAMPAIGNS.push(ensureNet(JSON.parse(JSON.stringify(c))));
      else {
        ex.name = c.name || ex.name;
        ex.updated = Math.max(ex.updated || 0, c.updated || 0);
        if (c.net) ex.net = Object.assign(ex.net || {}, c.net);
      }
      if (bundle.states && bundle.states[c.slug]) {
        try { localStorage.setItem(campKey(c.slug), JSON.stringify(bundle.states[c.slug])); } catch (e) {}
      }
    });
    writeCampaignIndex();
    var targetSlug = (bundle.curSlug && findCampBySlug(bundle.curSlug)) ? bundle.curSlug : (rt.CAMPAIGNS[0] && rt.CAMPAIGNS[0].slug);
    if (targetSlug) {
      setCur(targetSlug);
      var loaded = (bundle.states && bundle.states[targetSlug]) ? JSON.parse(JSON.stringify(bundle.states[targetSlug])) : ensureCampaignState(targetSlug);
      rt.state = loaded;
      rt.state.investigators = rt.state.investigators || [];
      rt.state.investigators.forEach(ensureCur);
      adoptMyInv();
    }
  }
  if (!opts.silent) {
    renderAll();
    if (rt.NET.online && rt.NET.id !== prevNetId) {
      /* Re-join room under restored netId so KP roster & card ownership align immediately */
      var oldRoom = rt.NET.room;
      netPost("/leave", { room: oldRoom, id: prevNetId, token: rt.NET.token }).catch(function () {});
      app.netConnectPl();
    }
    flashChip("✅ 已恢复玩家身份、角色卡、遇见记录与笔记");
    logShow("📱 已成功恢复个人存档（继承身份 ID：" + esc(rt.NET.id) + "）");
  }
  return true;
}

function fmtMigrateCode(code) {
  var s = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return s.length === 6 ? (s.slice(0, 3) + "-" + s.slice(3)) : s;
}

app.copyMigrateCode = function () {
  if (!LAST_MIGRATE_CODE) return;
  var txt = fmtMigrateCode(LAST_MIGRATE_CODE);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(function () { flashChip("已复制迁移码：" + txt); }).catch(function () { flashChip("迁移码：" + txt); });
  } else {
    flashChip("迁移码：" + txt);
  }
};

app.migrateCreate = function () {
  if (rt.MODE !== "pl") return;
  var base = plApiBase();
  if (!base) { ui.tell("请先填写 KP 服务器地址（或使用「导出迁移文件」离线迁移）。"); return; }
  var bundle = buildPlProfileBundle();
  fetch(base + "/migrate/create", {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ bundle: bundle })
  }).then(function (r) { return r.json(); }).then(function (d) {
    if (!d || !d.ok || !d.code) {
      ui.tell("生成迁移码失败：" + ((d && d.error) || "未知错误") + "\n若包含过多贴图，可先用「导出迁移文件」。");
      return;
    }
    LAST_MIGRATE_CODE = d.code;
    var pretty = fmtMigrateCode(d.code);
    var box = $("migrateCodeBox");
    if (box) {
      box.style.display = "flex";
      box.innerHTML = '<span>迁移码：</span><span class="migrate-code-val">' + esc(pretty) + '</span>' +
        '<button class="sm ghost" onclick="app.copyMigrateCode()">复制</button>' +
        '<span class="dim">15 分钟内有效 · 在手机/平板进房页或本页输入即可继承</span>';
    }
    flashChip("🔑 已生成换设备迁移码：" + pretty);
  }).catch(function (e) {
    ui.tell("连不上 KP 服务器，无法生成在线迁移码。\n你仍可点击「导出迁移文件」离线迁移。\n" + e.message);
  });
};

app.migrateClaim = function () {
  if (rt.MODE !== "pl") return;
  var base = plApiBase();
  var code = ($("migrateCodeIn") && $("migrateCodeIn").value || "").trim();
  if (!base) { ui.tell("请先填写 KP 服务器地址。"); return; }
  if (!code) { ui.tell("请先输入 6 位迁移码。"); return; }
  fetch(base + "/migrate/claim", {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ code: code })
  }).then(function (r) { return r.json(); }).then(function (d) {
    if (!d || !d.ok || !d.bundle) {
      ui.tell(d && d.error === "code invalid or expired" ? "迁移码无效或已过期，请在原设备重新生成。" : ("恢复失败：" + ((d && d.error) || "未知错误")));
      return;
    }
    if ($("migrateCodeIn")) $("migrateCodeIn").value = "";
    applyPlProfileBundle(d.bundle);
  }).catch(function (e) {
    ui.tell("连不上 KP 服务器：" + e.message);
  });
};

app.exportPlProfile = function () {
  if (rt.MODE !== "pl") return;
  var bundle = buildPlProfileBundle();
  var name = (bundle.netName || "玩家存档").replace(/[\\/:*?"<>|]+/g, "_");
  download("COC玩家迁移包-" + name + "-" + stamp() + ".json", JSON.stringify(bundle));
  flashChip("💾 已导出个人迁移包（含身份 ID、角色卡、遇见记录与笔记）");
};

app.importPlProfile = function (ev) {
  var f = ev && ev.target && ev.target.files && ev.target.files[0];
  if (ev && ev.target) ev.target.value = "";
  if (!f || rt.MODE !== "pl") return;
  var rd = new FileReader();
  rd.onload = function () {
    try {
      var o = JSON.parse(rd.result);
      if (!o || o.__type !== "coc-pl-profile") {
        ui.tell("这不是有效的玩家个人迁移包文件。");
        return;
      }
      applyPlProfileBundle(o);
    } catch (e) {
      ui.tell("解析迁移包失败：" + e.message);
    }
  };
  rd.readAsText(f);
};

/* ---- Browser Durability Guard + KP-hosted Player Cloud Vault ---- */
function cloudSaveCred() {
  var payload = (CLOUD.enabled || CLOUD.explicitOff)
    ? JSON.stringify({ account: CLOUD.account, pin: CLOUD.pin, enabled: !!CLOUD.enabled, explicitOff: !!CLOUD.explicitOff, lastSyncAt: CLOUD.lastSyncAt })
    : "";
  try {
    if (payload) localStorage.setItem(LS_CLOUD_CRED, payload);
    else localStorage.removeItem(LS_CLOUD_CRED);
  } catch (e) {}
  try {
    if (payload) sessionStorage.setItem(LS_CLOUD_CRED, payload);
    else sessionStorage.removeItem(LS_CLOUD_CRED);
  } catch (e) {}
}

function cloudInit() {
  if (rt.MODE !== "pl") return;
  var raw = "";
  try { raw = localStorage.getItem(LS_CLOUD_CRED) || ""; } catch (e) {}
  if (!raw) { try { raw = sessionStorage.getItem(LS_CLOUD_CRED) || ""; } catch (e) {} }
  if (raw) {
    try {
      var o = JSON.parse(raw);
      if (o && typeof o === "object") {
        CLOUD.explicitOff = !!o.explicitOff;
        if (o.account && o.pin) {
          CLOUD.account = String(o.account);
          CLOUD.pin = String(o.pin);
          CLOUD.enabled = (o.enabled !== false) && !CLOUD.explicitOff;
          CLOUD.lastSyncAt = +o.lastSyncAt || 0;
        }
      }
    } catch (e) {}
  }
  renderCloudUi();
}

function ensureDefaultCloudOn() {
  if (rt.MODE !== "pl") return;
  if (CLOUD.explicitOff) return;
  if (CLOUD.enabled && CLOUD.account && CLOUD.pin) {
    scheduleCloudBackup();
    return;
  }
  if (!plApiBase()) return;
  var mine = (typeof rt.myInv === "function") ? rt.myInv() : null;
  var rawAcc = (CLOUD.account || (mine && mine.name) || ($("netNamePl") && $("netNamePl").value.trim()) || rt.NET.name || "").trim();
  if (!rawAcc) rawAcc = "玩家-" + String(rt.NET.id || netId() || "pl").slice(-4);
  CLOUD.account = rawAcc.slice(0, 40);
  if (!CLOUD.pin || CLOUD.pin.length < 4) {
    CLOUD.pin = String(Math.floor(100000 + Math.random() * 900000));
  }
  CLOUD.enabled = true;
  CLOUD.explicitOff = false;
  cloudSaveCred();
  renderCloudUi();
  pushCloudBackup(true);
}

function renderCloudUi() {
  var accIn = $("cloudAccIn"), pinIn = $("cloudPinIn"), st = $("cloudStatus"), unbind = $("cloudUnbindBtn"), copyBtn = $("cloudCopyCredBtn"), foldTag = $("plSyncFoldTag");
  if (accIn && CLOUD.account && !accIn.value) accIn.value = CLOUD.account;
  if (pinIn && CLOUD.pin && !pinIn.value) pinIn.value = CLOUD.pin;
  if (unbind) unbind.style.display = CLOUD.enabled ? "" : "none";
  if (copyBtn) copyBtn.style.display = (CLOUD.account && CLOUD.pin) ? "" : "none";
  if (foldTag) {
    foldTag.textContent = CLOUD.enabled
      ? ("☁ 默认已开启（" + CLOUD.account + " · 口令 " + CLOUD.pin + "）")
      : (CLOUD.explicitOff ? "已手动暂停云备份" : (!rt.STORAGE_OK ? "⚠ 存储受限 · 联机自动开启云备份" : "联机后默认开启云备份"));
  }
  if (!st) return;
  if (!CLOUD.enabled) {
    st.textContent = CLOUD.explicitOff
      ? "你已手动暂停本机自动云备份；随时可点上方「☁ 保存/立即备份」重新开启。"
      : "进房连接 KP 服务器后会自动开启云端防丢备份（数据存在 KP 电脑硬盘，换链接/清缓存 1 秒找回）。";
    st.style.color = "";
    return;
  }
  if (CLOUD.syncing) {
    st.textContent = "☁ 正在同步到 KP 服务器（存档名：" + CLOUD.account + " · 找回口令：" + CLOUD.pin + "）…";
    st.style.color = "var(--gold2)";
    return;
  }
  if (CLOUD.lastErr) {
    st.textContent = "⚠ 云备份暂未同步（" + CLOUD.lastErr + "），联机恢复后会自动重试";
    st.style.color = "#e9a99f";
    return;
  }
  st.textContent = "☁ 自动云备份已开启（存档名：" + CLOUD.account + " · 找回口令：" + CLOUD.pin + "）· " + (CLOUD.lastSyncAt ? ("上次备份：" + modWhen(CLOUD.lastSyncAt)) : "等待首次同步");
  st.style.color = "var(--ok)";
}

function initBrowserStorageGuard() {
  if (window.cocDesktop || rt.MODE !== "pl") return;
  if (navigator.storage && typeof navigator.storage.persist === "function") {
    navigator.storage.persist().catch(function () {});
  }
  var warn = $("browserStorageWarn");
  if (!warn) return;
  if (!rt.STORAGE_OK) {
    warn.style.display = "block";
    warn.className = "browser-warn danger";
    warn.innerHTML = "<b>⚠ 当前浏览器处于无痕模式或禁用了本地存储</b>：关闭网页后本地缓存会被清空！请务必在下方右侧启用<b>「☁ 云存档自动备份」</b>，你的角色卡、身份 ID 与笔记会实时保存到 KP 服务器硬盘，下次进来输口令 1 秒恢复。";
    var card = $("plSyncCard"); if (card) card.open = true;
    renderCloudUi();
  } else {
    var idbOk = !!(window.COC_MEDIA && window.COC_MEDIA.hasIdb && window.COC_MEDIA.hasIdb());
    warn.style.display = "block";
    warn.className = "browser-warn";
    warn.innerHTML = "<b>💡 浏览器防丢档提示</b>：本机贴图已启用" + (idbOk ? " IndexedDB 扩容存储（约 30 MB）" : "本地存储") + "；但若 <b>KP 更换局域网 IP / 端口</b>，或 <b>iPhone Safari 长时间未访问自动清理缓存</b>，浏览器会按新网站隔离本地数据。强烈建议在下方右侧开启<b>「☁ 云存档自动备份」</b>（或在散团前导出迁移文件），换 IP / 换设备 1 秒找回全部数据。";
  }
}

function pushCloudBackup(quiet) {
  if (rt.MODE !== "pl" || !CLOUD.enabled || !CLOUD.account || !CLOUD.pin) return Promise.resolve(false);
  var base = plApiBase();
  if (!base) {
    CLOUD.lastErr = "未填 KP 地址";
    renderCloudUi();
    return Promise.resolve(false);
  }
  CLOUD.syncing = true; CLOUD.lastErr = ""; renderCloudUi();
  var bundle = buildPlProfileBundle();
  return fetch(base + "/profile/save", {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ account: CLOUD.account, pin: CLOUD.pin, bundle: bundle })
  }).then(function (r) { return r.json(); }).then(function (d) {
    CLOUD.syncing = false;
    if (!d || !d.ok) {
      CLOUD.lastErr = (d && d.error === "wrong pin") ? "口令与该存档名不匹配" : ((d && d.error) || "保存失败");
      renderCloudUi();
      if (!quiet) ui.tell("云存档备份失败：" + CLOUD.lastErr);
      return false;
    }
    CLOUD.lastSyncAt = d.updatedAt || Date.now();
    CLOUD.lastErr = "";
    cloudSaveCred();
    renderCloudUi();
    if (!quiet) flashChip("☁ 云存档已备份到 KP 服务器（" + CLOUD.account + "）");
    return true;
  }).catch(function () {
    CLOUD.syncing = false;
    CLOUD.lastErr = "连不上 KP 服务器";
    renderCloudUi();
    if (!quiet) ui.tell("连不上 KP 服务器，暂时无法备份云存档。");
    return false;
  });
}

function scheduleCloudBackup() {
  if (rt.MODE !== "pl" || !CLOUD.enabled || !CLOUD.account || !CLOUD.pin) return;
  if (CLOUD.timer) clearTimeout(CLOUD.timer);
  CLOUD.timer = setTimeout(function () {
    CLOUD.timer = null;
    pushCloudBackup(true);
  }, 2200);
}

app.cloudBindAndSave = function () {
  if (rt.MODE !== "pl") return;
  var acc = ($("cloudAccIn") && $("cloudAccIn").value || "").trim();
  var pin = ($("cloudPinIn") && $("cloudPinIn").value || "").trim();
  if (!acc) { ui.tell("请先填写云存档名（例如你的昵称或角色名）。"); return; }
  if (pin.length < 4) { ui.tell("请设置至少 4 位个人口令。"); return; }
  if (!plApiBase()) { ui.tell("请先填写 KP 服务器地址。"); return; }
  CLOUD.account = acc; CLOUD.pin = pin; CLOUD.enabled = true; CLOUD.explicitOff = false;
  cloudSaveCred();
  pushCloudBackup(false);
};

app.cloudCopyCred = function () {
  if (!CLOUD.account || !CLOUD.pin) return;
  var txt = "跑团助手云存档名：" + CLOUD.account + "\n找回口令：" + CLOUD.pin;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(function () { flashChip("📋 已复制云存档名与找回口令"); })
      .catch(function () { ui.tell(txt, { title: "我的云存档信息", icon: "☁" }); });
  } else {
    ui.tell(txt, { title: "我的云存档信息", icon: "☁" });
  }
};

app.cloudLoad = function () {
  if (rt.MODE !== "pl") return;
  var acc = ($("cloudAccIn") && $("cloudAccIn").value || "").trim();
  var pin = ($("cloudPinIn") && $("cloudPinIn").value || "").trim();
  var base = plApiBase();
  if (!base) { ui.tell("请先填写 KP 服务器地址。"); return; }
  if (!acc || !pin) { ui.tell("请填写要找回的云存档名与个人口令。"); return; }
  fetch(base + "/profile/load", {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ account: acc, pin: pin })
  }).then(function (r) { return r.json(); }).then(function (d) {
    if (!d || !d.ok || !d.bundle) {
      var msg = d && d.error === "profile not found" ? "服务器上没有找到该存档名。"
        : (d && d.error === "wrong pin" ? "个人口令不对，请重新核对。" : ("拉取失败：" + ((d && d.error) || "未知错误")));
      ui.tell(msg);
      return;
    }
    CLOUD.account = d.account || acc;
    CLOUD.pin = pin;
    CLOUD.enabled = true;
    CLOUD.lastSyncAt = d.updatedAt || Date.now();
    CLOUD.lastErr = "";
    cloudSaveCred();
    applyPlProfileBundle(d.bundle);
    renderCloudUi();
  }).catch(function (e) {
    ui.tell("连不上 KP 服务器：" + e.message);
  });
};

app.cloudUnbind = function () {
  if (rt.MODE !== "pl") return;
  CLOUD.enabled = false;
  CLOUD.explicitOff = true;
  if (CLOUD.timer) { clearTimeout(CLOUD.timer); CLOUD.timer = null; }
  cloudSaveCred();
  renderCloudUi();
  flashChip("已暂停本机自动云备份（KP 服务器上的旧备份仍保留）");
};

  rt.cloud = {
    ownerDisplayName: ownerDisplayName,
    plWasRebound: plWasRebound,
    cloudInit: cloudInit,
    ensureDefaultCloudOn: ensureDefaultCloudOn,
    renderCloudUi: renderCloudUi,
    initBrowserStorageGuard: initBrowserStorageGuard,
    scheduleCloudBackup: scheduleCloudBackup,
    pushCloudBackup: pushCloudBackup,
    buildPlProfileBundle: buildPlProfileBundle,
    applyPlProfileBundle: applyPlProfileBundle,
    applyPendingCloud: function (pendingCloud) {
      if (!pendingCloud) return;
      if (pendingCloud.explicitOff) {
        CLOUD.enabled = false;
        CLOUD.explicitOff = true;
        cloudSaveCred();
        renderCloudUi();
        return;
      }
      if (!pendingCloud.account && !pendingCloud.pin) return;
      if (pendingCloud.account) CLOUD.account = String(pendingCloud.account).slice(0, 40);
      if (pendingCloud.pin && String(pendingCloud.pin).length >= 4) CLOUD.pin = String(pendingCloud.pin).slice(0, 64);
      CLOUD.enabled = !!(CLOUD.account && CLOUD.pin);
      CLOUD.explicitOff = false;
      CLOUD.lastSyncAt = Date.now();
      cloudSaveCred();
      renderCloudUi();
    }
  };
})(window.__COC_RT);
