/* ============================================================
   Map & Scene Pinboard Controller (大地图 · 场景定位画布)
   Extracted from console-app.js — depends on window.__COC_RT
   ============================================================ */
(function (rt) {
  if (!rt) return;
  var $ = rt.$, esc = rt.esc, uid = rt.uid, app = rt.app, ui = rt.ui,
      save = rt.save, publishNow = rt.publishNow, renderAll = rt.renderAll,
      isKpSide = rt.isKpSide, canAct = rt.canAct, findIn = rt.findIn, findInv = rt.findInv,
      roster = rt.roster, derived = rt.derived, invPlain = rt.invPlain, invLabel = rt.invLabel,
      npcHtag = rt.npcHtag, locChain = rt.locChain, switchTab = rt.switchTab, curTab = rt.curTab,
      bcPending = rt.bcPending, flashChip = rt.flashChip, logShow = rt.logShow,
      imgGet = rt.imgGet, imgPut = rt.imgPut, imgDrop = rt.imgDrop, imgUsedBytes = rt.imgUsedBytes,
      IMG_BUDGET = rt.IMG_BUDGET, fileToImg = rt.fileToImg, serveImgs = rt.serveImgs, requestImgs = rt.requestImgs,
      encLoad = rt.encLoad, encSave = rt.encSave, publicProject = rt.publicProject,
      pickProj = rt.pickProj, pubPick = rt.pubPick, pickOptHtml = rt.pickOptHtml,
      refInfo = rt.refInfo, imgBlock = rt.imgBlock, bindImgs = rt.bindImgs,
      kpRefTargetStatus = rt.kpRefTargetStatus, kpConfirmAddRef = rt.kpConfirmAddRef,
      kpConfirmPublishExistingRef = rt.kpConfirmPublishExistingRef,
      kpPromptCascadeForRevealed = rt.kpPromptCascadeForRevealed, revealLocCore = rt.revealLocCore,
      netPost = rt.netPost;

var MAP_UI = { locId: null, tool: "select", board: null, selectedPinId: null, hoverPinId: null, parentStack: [], doodleColor: "", showSnapZones: false, rosterMode: "pub" };
var MAP_FLOAT_KEY = rt.ls ? rt.ls("map_float_v1") : "coc_map_float_v1";
var MAP_FLOAT = { open: false, max: false, ui: { float: true, x: 0, y: 0, w: 0, h: 0 } };
function isMapOpen() {
  var d = $("mapFloatDrawer");
  return !!(d && d.classList.contains("open"));
}
function mapCombatMetaFor(kind, refId) {
  if (!refId || (kind !== "pc" && kind !== "npc")) return null;
  var cv = rt.cview ? rt.cview() : null;
  if (!cv || !cv.on || !Array.isArray(cv.units) || !cv.units.length) return null;
  var matchK = kind === "pc" ? "inv" : "npc";
  var units = cv.units.filter(function (u) { return u && u.k === matchK && u.ref === refId; });
  if (!units.length) return null;
  var activeUid = rt.cuActive ? rt.cuActive(cv.units) : null;
  var isAct = units.some(function (u) { return u.u === activeUid; });
  var chosen = units.filter(function (u) { return u.u === activeUid; })[0] || units[0];
  var fi = rt.cuFactionInfo ? rt.cuFactionInfo(chosen) : (window.COC_MAP && window.COC_MAP.getFactionInfo ? window.COC_MAP.getFactionInfo(chosen.faction, chosen.side) : null);
  return {
    faction: fi ? fi.key : "",
    factionColor: fi ? fi.color : "",
    factionName: fi ? fi.name : "",
    factionBg: fi ? fi.bg : "",
    factionBorder: fi ? fi.border : "",
    factionText: fi ? fi.text : "",
    isCombatActive: isAct
  };
}
var DOODLE_COLOR_KEY = rt.ls("doodle_color_v1");
var PL_DOODLE_PALETTE = [
  { c: "#6ef3d6", name: "青绿" },
  { c: "#74b9ff", name: "天蓝" },
  { c: "#ff7675", name: "珊瑚红" },
  { c: "#fdcb6e", name: "琥珀黄" },
  { c: "#d6a2e8", name: "淡紫" },
  { c: "#55efc4", name: "翠绿" },
  { c: "#ffffff", name: "纯白" }
];
function getDoodleColor() {
  if (isKpSide()) return "#ffd666";
  if (!MAP_UI.doodleColor) {
    try { MAP_UI.doodleColor = localStorage.getItem(DOODLE_COLOR_KEY) || ""; } catch (e) {}
  }
  return /^#[0-9a-fA-F]{6}$/.test(MAP_UI.doodleColor || "") ? MAP_UI.doodleColor : "#6ef3d6";
}
function renderPlDoodlePalette() {
  var box = $("plDoodleColors");
  if (!box || isKpSide() || !canAct()) return;
  var cur = getDoodleColor().toLowerCase();
  box.innerHTML = '<span class="dim" style="font-size:11px">画笔色：</span>' +
    PL_DOODLE_PALETTE.map(function (p) {
      var on = p.c.toLowerCase() === cur;
      return '<button type="button" class="doodle-dot' + (on ? " on" : "") + '" style="background:' + p.c + '" title="' + p.name + ' (' + p.c + ')" onclick="app.mapSetDoodleColor(\'' + p.c + '\')"></button>';
    }).join("") +
    '<input type="color" class="doodle-color-pick" value="' + cur + '" title="自定义任意画笔颜色" onchange="app.mapSetDoodleColor(this.value)">';
}

/* PL-only private map-pin jump references: stored strictly in local ENC_KEY (never sent over network, only visible to this PL) */
function plPinRefsKey(locId, pinId) {
  var slug = (typeof rt.CUR !== "undefined" && rt.CUR && rt.CUR.slug) ? rt.CUR.slug : "_default";
  return slug + "|" + String(locId || "") + "|" + String(pinId || "");
}
function plPinRefsGet(locId, pinId) {
  if (isKpSide() || !canAct() || !locId || !pinId) return [];
  var o = encLoad();
  var bag = o.__mapPinRefs;
  if (!bag || typeof bag !== "object") return [];
  var list = bag[plPinRefsKey(locId, pinId)];
  return Array.isArray(list) ? list : [];
}
function plPinRefsAdd(locId, pinId, t, id) {
  if (isKpSide() || !canAct() || !locId || !pinId || !/^(c|l|n)$/.test(t) || !id) return false;
  var o = encLoad();
  o.__mapPinRefs = (o.__mapPinRefs && typeof o.__mapPinRefs === "object") ? o.__mapPinRefs : {};
  var k = plPinRefsKey(locId, pinId);
  var list = Array.isArray(o.__mapPinRefs[k]) ? o.__mapPinRefs[k] : [];
  if (!list.some(function (r) { return r && r.t === t && r.id === id; })) {
    list.push({ t: t, id: id });
    if (list.length > 16) list = list.slice(-16);
    o.__mapPinRefs[k] = list;
    encSave(o);
  }
  return true;
}
function plPinRefsDel(locId, pinId, idx) {
  if (isKpSide() || !canAct() || !locId || !pinId) return false;
  var o = encLoad();
  var bag = o.__mapPinRefs;
  var k = plPinRefsKey(locId, pinId);
  if (!bag || !Array.isArray(bag[k])) return false;
  bag[k].splice(idx, 1);
  if (!bag[k].length) delete bag[k];
  encSave(o);
  return true;
}

function mapResolveParentLoc(curLoc) {
  if (!curLoc) return null;
  // 1. Prefer nearest accessible ancestor in the location tree (parent -> grandparent...)
  var chain = locChain(curLoc.id);
  for (var i = chain.length - 2; i >= 0; i--) {
    var anc = chain[i];
    if (!anc || anc.id === curLoc.id) continue;
    if (isKpSide() || (anc.map && anc.map.imgId)) return anc;
  }
  // 2. Fallback to drill-down navigation history stack (handles sibling/cross-tree drill-down)
  var stack = MAP_UI.parentStack || [];
  for (var j = stack.length - 1; j >= 0; j--) {
    var prev = mapFindLoc(stack[j]);
    if (prev && prev.id !== curLoc.id && (isKpSide() || (prev.map && prev.map.imgId))) return prev;
  }
  return null;
}

function mapEnterSubLoc(targetId) {
  if (!targetId) return;
  if (MAP_UI.locId && MAP_UI.locId !== targetId) {
    MAP_UI.parentStack = (MAP_UI.parentStack || []).filter(function (id) { return id !== targetId; });
    MAP_UI.parentStack.push(MAP_UI.locId);
    if (MAP_UI.parentStack.length > 20) MAP_UI.parentStack.shift();
  }
  MAP_UI.locId = targetId;
  MAP_UI.selectedPinId = null;
  MAP_UI.hoverPinId = null;
  renderMapView(true);
}

function mapVisibleLocations() {
  var sc = rt.state.scenario || {};
  var list = sc.locations || [];
  if (isKpSide()) return list;
  return list.filter(function (l) { return !!(l && l.map && l.map.imgId); });
}

function mapFindLoc(id) {
  if (!id) return null;
  var sc = rt.state.scenario || {};
  return findIn(sc.locations || [], id);
}

function mapEnsureSelection() {
  var locs = mapVisibleLocations();
  if (MAP_UI.locId && locs.some(function (l) { return l.id === MAP_UI.locId; })) return mapFindLoc(MAP_UI.locId);
  var sc = rt.state.scenario || {};
  if (sc.activeMapLocId && locs.some(function (l) { return l.id === sc.activeMapLocId; })) {
    MAP_UI.locId = sc.activeMapLocId;
    return mapFindLoc(MAP_UI.locId);
  }
  var withMap = locs.filter(function (l) { return l.map && l.map.imgId; })[0];
  var pick = withMap || locs[0] || null;
  MAP_UI.locId = pick ? pick.id : null;
  return pick;
}

function mapResolvePinMeta(p) {
  if (!p) return { text: "", hidden: false, dead: false, hasMap: false };
  var sc = rt.state.scenario || {};
  var cm = mapCombatMetaFor(p.kind, p.refId);
  var withCombat = function (obj) { return cm ? Object.assign(obj, cm) : obj; };
  if (isKpSide()) {
    var revLoc = {};
    (sc.locations || []).forEach(function (l) { if (l.revealed) revLoc[l.id] = 1; });
    if (p.kind === "pc") {
      var inv = p.refId ? findInv(p.refId) : null;
      return withCombat({
        text: p.label || (inv ? invPlain(inv) : "调查员"),
        hidden: !!p.hidden,
        dead: !!(inv && inv.status && inv.status.dead),
        avatar: (inv && inv.avatar) || p.avatar || ""
      });
    }
    if (p.kind === "npc") {
      var n = p.refId ? findIn(sc.npcs || [], p.refId) : null;
      var pubNpc = !!(n && (n.appear || []).some(function (a) { return a.visible && revLoc[a.loc]; }));
      return withCombat({
        text: p.label || (n ? ((n.name || "NPC") + npcHtag(n)) : "NPC"),
        hidden: !!p.hidden || !pubNpc,
        avatar: (n && n.avatar) || p.avatar || ""
      });
    }
    if (p.kind === "kp") {
      return {
        text: p.label || "守密人 KP",
        hidden: !!p.hidden,
        avatar: (rt.state && rt.state.kpAvatar) || p.avatar || ""
      };
    }
    if (p.kind === "loc") {
      var l = p.refId ? findIn(sc.locations || [], p.refId) : null;
      return {
        text: p.label || (l ? (l.name || "地点") : "地点"),
        hidden: !!p.hidden || !(l && l.revealed),
        hasMap: !!(l && l.map && l.map.imgId)
      };
    }
    if (p.kind === "clue") {
      var c = p.refId ? findIn(sc.clues || [], p.refId) : null;
      return {
        text: p.label || (c ? (c.title || "线索") : "线索"),
        hidden: !!p.hidden || !(c && c.revealed)
      };
    }
    return { text: p.label || "物件", hidden: !!p.hidden };
  }
  /* PL / OB read-only view */
  if (p.kind === "pc") {
    var pi = p.refId ? findInv(p.refId) : null;
    return withCombat({
      text: p.label || p.liveName || (pi ? invPlain(pi) : "调查员"),
      hidden: false,
      dead: !!(p.dead || (pi && pi.status && pi.status.dead)),
      avatar: p.avatar || (pi && pi.avatar) || ""
    });
  }
  if (p.kind === "npc") {
    var pn = p.refId ? findIn(sc.npcs || [], p.refId) : null;
    return withCombat({
      text: p.label || p.liveName || (pn ? ((pn.name || "NPC") + npcHtag(pn)) : "NPC"),
      hidden: false,
      avatar: p.avatar || (pn && pn.avatar) || ""
    });
  }
  if (p.kind === "kp") {
    return {
      text: p.label || p.liveName || "守密人 KP",
      hidden: false,
      avatar: p.avatar || (rt.state && rt.state.kpAvatar) || ""
    };
  }
  if (p.kind === "loc") {
    var pl = p.refId ? findIn(sc.locations || [], p.refId) : null;
    return {
      text: p.label || p.liveName || (pl ? pl.name : "地点"),
      hidden: false,
      hasMap: !!(p.hasMap || (pl && pl.map && pl.map.imgId))
    };
  }
  return { text: p.label || p.liveName || "", hidden: false, dead: !!p.dead };
}

function handleMapDrillDown(pin, overlay) {
  if (!window.COC_MAP || typeof window.COC_MAP.resolveDrillTarget !== "function") return;
  var curLoc = mapFindLoc(MAP_UI.locId);
  var sc = rt.state.scenario || {};
  var res = window.COC_MAP.resolveDrillTarget({
    curLoc: curLoc,
    locations: sc.locations || [],
    pin: pin || null,
    overlay: overlay || null,
    isKp: isKpSide()
  });
  if (!res || res.action === "ignore") return;
  if (res.action === "enter" && res.loc) {
    mapEnterSubLoc(res.loc.id);
    flashChip("🗺 已进入「" + (res.loc.name || "内部地图") + "」内部地图（点左上角「⬅ 返回父图」可退回）");
    return;
  }
  if (res.action === "enter_empty_kp" && res.loc) {
    mapEnterSubLoc(res.loc.id);
    flashChip("已切换至「" + (res.loc.name || "子地点") + "」（尚未导入内部底图）");
    return;
  }
  if (res.action === "choose" && Array.isArray(res.locs) && res.locs.length) {
    var names = res.locs.map(function (l) { return "· " + (l.name || "未命名地点"); }).join("\n");
    ui.tell("当前地图下有多个已下发的内部地图，请双击图上对应地点标记，或点击右上角下拉列表切换进入：\n\n" + names, {
      title: "选择要进入的内部地图",
      icon: "🗺"
    });
    return;
  }
  if (res.action === "no_map") {
    if (!isKpSide()) {
      var msg = res.isBlank
        ? ("「" + res.name + "」暂未下发可进入的内部地图。\n\n守密人尚未下发该地图的下级内部地图；如后续下发，双击对应地点或地图即可进入。")
        : ("「" + res.name + "」暂未开放内部地图。\n\n守密人尚未下发该地点的内部地图。");
      ui.tell(msg, { title: "暂无内部地图", icon: "🗺" });
    } else {
      flashChip("「" + res.name + "」尚未导入或关联内部地图", true);
    }
  }
}

function formatPinLocationText(pin) {
  if (!pin) return "";
  if (pin.x > 1.005) return "棋子备选区（未拖入地图）";
  if (pin.zoneName) return String(pin.zoneName);
  if (pin.kind === "pc" || pin.kind === "npc" || pin.kind === "kp") return "自由区域（未吸附到地点）";
  return "";
}

function renderMapPinPopover() {
  var card = $("mapPinCard");
  if (!card) return;
  var curLoc = mapFindLoc(MAP_UI.locId);
  var map = curLoc && curLoc.map && curLoc.map.imgId ? curLoc.map : null;
  if (!map || !MAP_UI.board) { card.style.display = "none"; return; }
  var pins = map.pins || [];

  // Hover previews hovered pin; otherwise clicked pin stays pinned ("常驻")!
  var pinnedId = MAP_UI.selectedPinId;
  var activeId = MAP_UI.hoverPinId || pinnedId;
  var pin = activeId ? pins.filter(function (p) { return p && p.id === activeId; })[0] : null;
  if (!pin) {
    card.style.display = "none";
    card.classList.remove("pinned");
    return;
  }

  var isPinned = !!(pinnedId && pin.id === pinnedId);
  var meta = mapResolvePinMeta(pin);
  var sc = rt.state.scenario || {};
  var pProj = isKpSide() ? sc : publicProject();
  var isAvPin = (pin.kind === "pc" || pin.kind === "npc" || pin.kind === "kp");
  var headAvHtml = (isAvPin && rt.avatarHtml)
    ? rt.avatarHtml(meta.avatar || pin.avatar || "", meta.text || pin.label || "", pin.kind, {
        size: 30, dead: !!meta.dead,
        onclick: (meta.avatar || pin.avatar) ? ("app.viewAvatarFull('" + esc(meta.avatar || pin.avatar) + "','" + esc(meta.text || pin.label || "") + "')") : "",
        title: (meta.avatar || pin.avatar) ? "点击查看高清立绘" : ""
      })
    : "";
  var title = (isAvPin ? "" : ((pin.icon || (pin.kind === "loc" ? "📍" : pin.kind === "clue" ? "🔎" : "📌")) + " ")) +
    (meta.text || pin.label || "标记");

  var bodyText = "";
  var extraBtns = "";
  var collectedRefs = [];
  var seenRefKey = {};
  function addRefList(arr) {
    (arr || []).forEach(function (r) {
      if (!r || !r.t || !r.id) return;
      if (!isKpSide() && r.pub === false) return;
      var k = r.t + ":" + r.id;
      if (seenRefKey[k]) return;
      var info = refInfo(r, pProj);
      if (!info || !info.ok) return;
      seenRefKey[k] = 1;
      collectedRefs.push({ t: r.t, id: r.id, kind: info.kind, label: info.label, priv: r.pub === false });
    });
  }

  var jmpCtx = isKpSide() ? "scn" : "exp";
  if (pin.kind === "pc" && pin.refId) {
    var inv = findInv(pin.refId);
    if (inv) {
      var dv = derived(inv);
      bodyText = (inv.occupation ? ("职业：" + inv.occupation + "\n") : "") +
        "体力 HP：" + ((inv.hp && inv.hp.cur) || 0) + "/" + dv.hpMax +
        " · 理智 SAN：" + ((inv.san && inv.san.cur) || 0) +
        (inv.status && inv.status.dead ? "\n状态：💀 已死亡" : "");
      if (isPinned) {
        extraBtns += '<button class="sm ghost" onclick="app.mapJumpInv(\'' + inv.id + '\')">🕵️ 跳转角色卡 ▸</button>';
      }
    }
  } else if (pin.kind === "npc" && pin.refId) {
    var np = findIn(pProj.npcs || [], pin.refId);
    if (np) {
      bodyText = (np.role || "（暂无公开简介）");
      addRefList(np.refs);
      if (isPinned) {
        extraBtns += '<button class="sm ghost" onclick="app.jmp(\'' + jmpCtx + '\',\'n\',\'' + np.id + '\')">👤 跳转 NPC ▸</button>';
      }
    }
  } else if (pin.kind === "clue" && pin.refId) {
    var cl = findIn(pProj.clues || [], pin.refId);
    if (cl) {
      bodyText = cl.text || "（暂无正文）";
      addRefList(cl.refs);
      if (isPinned) {
        extraBtns += '<button class="sm ghost" onclick="app.jmp(\'' + jmpCtx + '\',\'c\',\'' + cl.id + '\')">🔎 跳转线索 ▸</button>';
      }
    }
  } else if (pin.kind === "loc" && pin.refId) {
    var lc = findIn(pProj.locations || [], pin.refId);
    if (lc) {
      var hasSub = !!(lc.map && lc.map.imgId);
      bodyText = (lc.desc || "（暂无公开描述）") + (hasSub ? "\n🗺 已有内部地图（双击可进入）" : "\n（暂未下发内部地图）");
      addRefList(lc.refs);
      if (isPinned) {
        if (hasSub || isKpSide()) extraBtns += '<button class="sm" onclick="app.mapDrillTo(\'' + lc.id + '\')">🗺 进内部图 ▸</button>';
        extraBtns += '<button class="sm ghost" onclick="app.jmp(\'' + jmpCtx + '\',\'l\',\'' + lc.id + '\')">📍 跳转地点 ▸</button>';
      }
    }
  } else if (pin.kind === "prop") {
    bodyText = pin.status ? ("当前状态：" + pin.status) : "场景物件 / 状态标记";
    var canFlip = isKpSide() && (pin.icon === "🔒" || pin.icon === "🚪" || pin.icon === "🕯️" || pin.icon === "🌑");
    if (isPinned && canFlip) {
      extraBtns += '<button class="sm" onclick="app.mapPinToggleProp(\'' + pin.id + '\')">🔄 切换状态</button>';
    }
  }

  // Merge custom jump references attached directly to this pin (strictly redacted on PL/OB)
  addRefList(pin.refs);

  // PL's own private local jump references (different color, strictly visible only to this PL)
  var ownRefs = [];
  if (!isKpSide() && canAct()) {
    plPinRefsGet(curLoc.id, pin.id).forEach(function (r, idx) {
      if (!r || !r.t || !r.id) return;
      var info = refInfo(r, pProj);
      if (!info || !info.ok) return;
      ownRefs.push({ t: r.t, id: r.id, kind: info.kind, label: info.label, idx: idx });
    });
  }

  if (!isPinned && bodyText.length > 110) bodyText = bodyText.slice(0, 110) + "…";

  var refsHtml = collectedRefs.length
    ? '<div class="map-pin-card-refs"><span class="dim" style="font-size:11px">🔗 KP 引用：</span>' +
        collectedRefs.map(function (r) {
          var lbl = r.kind + "：" + r.label;
          var pCls = r.priv ? " priv" : "";
          var pre = r.priv ? "🔒 " : "";
          return '<button type="button" class="map-pin-ref-chip' + pCls + '" onclick="app.jmp(\'' + jmpCtx + '\',\'' + r.t + '\',\'' + r.id + '\')" title="' + esc(lbl + (r.priv ? "（仅KP可见）" : "")) + '">' + pre + esc(lbl) + ' ▸</button>';
        }).join("") +
      '</div>'
    : '';

  var ownRefsHtml = '';
  if (!isKpSide() && canAct() && (ownRefs.length || isPinned)) {
    ownRefsHtml = '<div class="map-pin-card-refs"><span class="dim" style="font-size:11px">✎ 我的跳转（仅你可见）：</span>' +
      ownRefs.map(function (r) {
        var lbl = r.kind + "：" + r.label;
        return '<span class="map-pin-ref-chip own" title="仅自己可见的私有跳转">' +
          '<span onclick="app.jmp(\'exp\',\'' + r.t + '\',\'' + r.id + '\')">✎ ' + esc(lbl) + ' ▸</span>' +
          (isPinned ? '<button type="button" class="map-pin-ref-del" title="移除我的跳转" onclick="event.stopPropagation();app.mapPlPinDelRef(\'' + pin.id + '\',' + r.idx + ')">×</button>' : '') +
        '</span>';
      }).join("") +
      (isPinned
        ? '<select style="width:100%;margin-top:4px;min-height:26px;padding:2px 6px;font-size:11.5px;border-style:dashed;border-color:#63c7a6" onchange="app.mapPlPinAddRef(\'' + pin.id + '\',this.value);this.value=\'\'">' +
            pickOptHtml(pubPick(pProj, null), '<option value="">+ 添加我的跳转（仅自己可见）…</option>') +
          '</select>'
        : '') +
    '</div>';
  }

  var kpNoteHtml = (isKpSide() && pin.kpNote)
    ? '<div class="map-pin-card-note">🔒 KP 备注：' + esc(pin.kpNote) + '</div>'
    : '';

  var badges = '';
  if (meta.factionColor) {
    badges += '<span class="tag" style="border-color:' + meta.factionBorder + ';background:' + meta.factionBg + ';color:' + meta.factionText + '">🚩 ' + esc(meta.factionName || '阵营') + '</span>';
  }
  if (meta.isCombatActive) {
    badges += '<span class="tag" style="border-color:#ffe066;color:#ffe066">⚔ 当前行动</span>';
  }
  if (pin.status) badges += '<span class="tag">' + esc(pin.status) + '</span>';
  if (pin.locked) badges += '<span class="tag" style="border-color:#f2cf74;color:#ffe699">🔒 已锁定</span>';
  if (isKpSide()) {
    badges += meta.hidden
      ? '<span class="tag" style="border-color:#c084fc;color:#e9d5ff;background:rgba(168,85,247,0.16)">🟣 未公开</span>'
      : '<span class="tag" style="border-color:#4ee09e;color:#bbf7d0;background:rgba(34,197,94,0.16)">🟢 已公开</span>';
  }
  if (isPinned) badges += '<span class="tag" style="border-color:#f2cf74;color:#ffe699">📌 常驻</span>';

  var canLockThis = window.COC_MAP && typeof window.COC_MAP.canToggleLockPin === "function"
    ? window.COC_MAP.canToggleLockPin(pin, { isKp: isKpSide(), canAct: canAct() })
    : isKpSide();
  if (isPinned && isKpSide()) {
    extraBtns = '<button class="sm ghost" onclick="app.mapSetPinHidden(\'' + esc(curLoc.id) + '\',\'' + esc(pin.id) + '\',' + (pin.hidden ? 'false' : 'true') + ')" title="收回公开棋子（对玩家隐藏）或重新公开">' +
      (pin.hidden ? '👁 公开棋子' : '↩ 收回棋子') + '</button>' + extraBtns;
  }
  if (isPinned && canLockThis) {
    extraBtns = '<button class="sm' + (pin.locked ? '' : ' ghost') + '" onclick="app.mapPinToggleLock(\'' + pin.id + '\')" title="锁定与解锁由 KP 与 PL 共享（调查员棋子双方均可操作）">' +
      (pin.locked ? '🔓 解锁棋子' : '🔒 锁定棋子') + '</button>' + extraBtns;
  }

  var footHtml = isPinned
    ? '<div class="map-pin-card-foot"><div style="display:flex;gap:5px;flex-wrap:wrap">' + extraBtns + '</div><button class="sm ghost" style="padding:2px 7px;min-height:24px" onclick="app.mapFocusPin(null)">关闭 ✕</button></div>'
    : '<div class="map-pin-card-foot"><span class="map-pin-card-hint">点击常驻此文字框' + (pin.kind === "loc" ? ' · 双击进入内部图' : '') + '</span></div>';

  var locReadout = formatPinLocationText(pin);
  var locLineHtml = "";
  if (locReadout) {
    if (pin.zoneName) {
      locLineHtml = '<button type="button" style="display:block;width:100%;text-align:left;cursor:pointer;margin:4px 0 6px;padding:4px 8px;border-radius:6px;background:rgba(200,162,75,0.16);border:1px solid rgba(200,162,75,0.48);font-size:12px;color:#f5dc96" onclick="app.mapFlashZone(\'' + esc(pin.zoneId || "") + '\',\'' + esc(pin.zoneName) + '\')" title="点击在地图上闪烁高亮该房间/地点，并点名同位置的所有角色">📍 当前位置：<b>' + esc(locReadout) + '</b> <span style="opacity:.75;font-size:11px">· 点此高亮同区全员</span></button>';
    } else {
      locLineHtml = '<div style="margin:4px 0 6px;padding:3px 7px;border-radius:6px;background:rgba(200,162,75,0.11);border:1px solid rgba(200,162,75,0.3);font-size:12px;color:#f5dc96">📍 当前位置：<b>' + esc(locReadout) + '</b></div>';
    }
  }

  card.className = "map-pin-card" + (isPinned ? " pinned" : "");
  card.innerHTML =
    '<div class="map-pin-card-head">' + headAvHtml + '<b>' + esc(title) + '</b>' + badges + '</div>' +
    locLineHtml +
    (bodyText ? '<div class="map-pin-card-body">' + esc(bodyText) + '</div>' : '') +
    refsHtml +
    ownRefsHtml +
    kpNoteHtml +
    footHtml;
  card.style.display = "block";
  bindImgs(card);
  positionMapPinPopover(pin.id);
}

function positionMapPinPopover(pinId) {
  var card = $("mapPinCard");
  if (!card || card.style.display === "none" || !MAP_UI.board) return;
  var pos = MAP_UI.board.getPinScreenPos(pinId || MAP_UI.hoverPinId || MAP_UI.selectedPinId);
  if (!pos) { card.style.display = "none"; return; }
  var cw = card.offsetWidth || 220;
  var ch = card.offsetHeight || 90;
  var pad = 10;
  // Place right beside the pin (prefer right-top, flip left if near right edge)
  var left = pos.x + 26;
  if (left + cw > pos.stageW - pad) left = pos.x - cw - 26;
  left = Math.max(pad, Math.min(pos.stageW - cw - pad, left));
  var top = pos.y - ch / 2;
  top = Math.max(pad, Math.min(pos.stageH - ch - pad - 24, top));
  card.style.left = Math.round(left) + "px";
  card.style.top = Math.round(top) + "px";
}

function bindMapBoard() {
  var cv = $("mapCanvas");
  if (!cv || !window.COC_MAP) return;
  MAP_UI.board = window.COC_MAP.createBoard(cv, {
    isKp: isKpSide(),
    canAct: canAct(),
    getImgData: function (id) {
      var d = imgGet(id);
      if (!d && rt.NET.online) requestImgs([id]);
      return d;
    },
    resolvePinMeta: mapResolvePinMeta,
    onSelectPin: function (pin) {
      MAP_UI.selectedPinId = pin ? pin.id : null;
      renderMapInspector();
      renderMapPinPopover();
    },
    onHoverPin: function (pin) {
      MAP_UI.hoverPinId = pin ? pin.id : null;
      renderMapPinPopover();
    },
    onPinActivate: function (pin) {
      if (!pin) return;
      MAP_UI.selectedPinId = pin.id;
      renderMapInspector();
      renderMapPinPopover();
    },
    onPinDblClick: function (pin) {
      handleMapDrillDown(pin, null);
    },
    onCanvasDblClick: function (_nx, _ny, hitOverlay) {
      handleMapDrillDown(null, hitOverlay || null);
    },
    onViewChange: function () {
      positionMapPinPopover();
    },
    onMapMutate: function () {
      save();
      renderMapInspector();
      publishNow();
    },
    onPinMove: function (pin, meta) {
      if (!pin || !MAP_UI.locId) return;
      renderMapInspector();
      renderMapPinPopover();
      var dispName = mapResolvePinMeta(pin).text || pin.label || "棋子";
      if (pin.zoneName) {
        flashChip("🧲 「" + dispName + "」已吸附至「" + pin.zoneName + "」");
      }
      if (rt.NET.online) {
        netPost("/event", {
          room: rt.NET.room, from: rt.NET.id, type: "mpmove",
          payload: {
            locId: MAP_UI.locId,
            pinId: pin.id,
            x: pin.x,
            y: pin.y,
            zoneId: pin.zoneId || "",
            zoneName: pin.zoneName || "",
            skipSnap: !!(meta && meta.skipSnap),
            ts: Date.now()
          }
        }).catch(function () {});
      }
      if (!isKpSide()) save();
    },
    onLockedDragAttempt: function (pin) {
      flashChip("🔒 「" + (mapResolvePinMeta(pin).text || pin.label || "棋子") + "」已锁定，点击「🔓 解锁棋子」后才可移动", true);
    },
    onPing: function (nx, ny) {
      if (!isKpSide() || !MAP_UI.locId) return;
      var loc = mapFindLoc(MAP_UI.locId);
      if (rt.NET.online) {
        netPost("/event", {
          room: rt.NET.room, from: rt.NET.id, type: "mpping",
          payload: { locId: MAP_UI.locId, locName: loc ? (loc.name || "") : "", x: nx, y: ny, ts: Date.now() }
        }).catch(function () {});
      }
      if (rt.triggerAutoSfx) rt.triggerAutoSfx("bell");
      flashChip("🎯 已向全房发送聚光灯定位");
    },
    onDoodle: function (stroke) {
      if (!canAct() || !MAP_UI.locId || !stroke || !Array.isArray(stroke.points) || stroke.points.length < 2) return;
      if (rt.NET.online) {
        netPost("/event", {
          room: rt.NET.room, from: rt.NET.id, type: "mpdraw",
          payload: { locId: MAP_UI.locId, points: stroke.points, color: stroke.color, by: stroke.by || (rt.whoSign ? rt.whoSign() : ""), ts: Date.now() }
        }).catch(function () {});
      }
    }
  });
  var chipsBox = $("mapPropChips");
  if (chipsBox && window.COC_MAP) {
    chipsBox.innerHTML = window.COC_MAP.PROP_PRESETS.map(function (pr) {
      return '<span class="chip" onclick="app.mapAddProp(\'' + pr.key + '\')" title="放置「' + esc(pr.label) + '」圆形小图标标记到地图中心">' + pr.icon + " " + esc(pr.label) + "</span>";
    }).join("") + '<span class="chip" onclick="app.mapAddProp(\'custom\')">📌 自定义</span>';
  }
  var stageEl = $("mapStage");
  if (stageEl && typeof ResizeObserver === "function" && !stageEl.__roBound) {
    stageEl.__roBound = 1;
    var roTimer = 0;
    new ResizeObserver(function () {
      if (!isMapOpen() || !MAP_UI.board) return;
      clearTimeout(roTimer);
      roTimer = setTimeout(function () {
        if (MAP_UI.board && typeof MAP_UI.board.resize === "function") MAP_UI.board.resize();
        positionMapPinPopover(MAP_UI.selectedPinId || MAP_UI.hoverPinId);
      }, 60);
    }).observe(stageEl);
  }
  if (rt.pnlUiLoad) rt.pnlUiLoad(MAP_FLOAT_KEY, MAP_FLOAT.ui);
  if (rt.bindPanel) {
    rt.bindPanel("mapFloatDrawer", MAP_FLOAT.ui, function () { return true; }, MAP_FLOAT_KEY, mapFloatApply);
  }
  mapFloatApply();
  document.addEventListener("mouseup", function () {
    if (rt.pnlResizeCheck && isMapOpen() && !MAP_FLOAT.max && MAP_FLOAT.ui.float) {
      rt.pnlResizeCheck("mapFloatDrawer", MAP_FLOAT.ui, true, MAP_FLOAT_KEY);
    }
  });
}

function handleMapPingEvent(p) {
  if (!p || !p.locId) return;
  var loc = mapFindLoc(p.locId);
  var nm = (loc && loc.name) || p.locName || "地图";
  if (isMapOpen() && MAP_UI.locId === p.locId && MAP_UI.board) {
    MAP_UI.board.ping(p.x, p.y, "🎯 守密人指点");
    return;
  }
  if (rt.bumpUnread) rt.bumpUnread("map", 1);
  flashChip("🎯 守密人在地图「" + nm + "」上指了指某个位置");
  if (loc && loc.map && loc.map.imgId && isMapOpen()) {
    MAP_UI.locId = loc.id;
    renderMapView(true);
    if (MAP_UI.board) MAP_UI.board.ping(p.x, p.y, "🎯 守密人指点");
  }
}

function handleMapDoodleEvent(p) {
  if (!p || !p.locId || !Array.isArray(p.points) || p.points.length < 2) return;
  if (!isMapOpen() && rt.bumpUnread) rt.bumpUnread("map", 1);
  if (MAP_UI.locId === p.locId && MAP_UI.board && typeof MAP_UI.board.addDoodle === "function") {
    MAP_UI.board.addDoodle({ points: p.points, color: p.color || "#6ef3d6", by: p.by || "" });
  }
}

function handleMapDoodleClearEvent(p) {
  if (!p) return;
  if ((!p.locId || MAP_UI.locId === p.locId) && MAP_UI.board && typeof MAP_UI.board.clearDoodles === "function") {
    MAP_UI.board.clearDoodles();
  }
}

function handleMapPinMoveEvent(p) {
  if (!p || !p.locId || !p.pinId) return;
  var loc = mapFindLoc(p.locId);
  if (!loc || !loc.map || !Array.isArray(loc.map.pins)) return;
  var pin = loc.map.pins.filter(function (x) { return x && x.id === p.pinId; })[0];
  if (!pin) return;
  // Security guard on KP side: remote PLs may only move unlocked PC pins
  if (isKpSide() && (pin.kind !== "pc" || pin.locked)) return;
  var nx = Number(p.x), ny = Number(p.y);
  if (!isFinite(nx) || !isFinite(ny)) return;
  if (isKpSide() && window.COC_MAP && typeof window.COC_MAP.resolveTokenSnap === "function") {
    // Re-run authoritative snap + anti-overlap on KP side so simultaneous PL moves never collide
    var resolved = window.COC_MAP.resolveTokenSnap(loc.map, pin, nx, ny, { isKp: false, skipSnap: !!p.skipSnap });
    pin.x = resolved.x;
    pin.y = resolved.y;
    pin.zoneId = resolved.zoneId || "";
    pin.zoneName = resolved.zoneName || "";
  } else {
    pin.x = Math.max(-0.45, Math.min(1.45, Math.round(nx * 10000) / 10000));
    pin.y = Math.max(-0.45, Math.min(1.45, Math.round(ny * 10000) / 10000));
    if (typeof p.zoneId === "string") pin.zoneId = p.zoneId.slice(0, 64);
    if (typeof p.zoneName === "string") pin.zoneName = p.zoneName.slice(0, 80);
  }
  save();
  if (MAP_UI.locId === p.locId) {
    renderMapView();
  }
  if (isKpSide()) publishNow();
}

function handleMapPinLockEvent(p) {
  if (!p || !p.locId || !p.pinId) return;
  var loc = mapFindLoc(p.locId);
  if (!loc || !loc.map || !Array.isArray(loc.map.pins)) return;
  var pin = loc.map.pins.filter(function (x) { return x && x.id === p.pinId; })[0];
  if (!pin) return;
  // Security guard on KP side: remote PLs may only lock/unlock PC pins
  if (isKpSide() && pin.kind !== "pc") return;
  pin.locked = !!p.locked;
  save();
  if (MAP_UI.locId === p.locId) {
    renderMapView();
  }
  if (isKpSide()) publishNow();
}

function applyPushedMapToLoc(loc, item, replacePins) {
  if (!loc || !item || !item.data) return null;
  if (imgUsedBytes() + item.data.length > IMG_BUDGET) return null;
  var iid = uid();
  if (!imgPut(iid, item.data)) return null;
  var hadMap = !!(loc.map && loc.map.imgId);
  var prev = loc.map || { fog: { enabled: false, ops: [] }, pins: [], overlays: [] };
  if (prev.imgId) imgDrop(prev.imgId);
  var prevOvById = {};
  (prev.overlays || []).forEach(function (o) {
    if (o && o.id) prevOvById[o.id] = !!o.revealed;
    if (o && o.imgId) imgDrop(o.imgId);
  });
  var nextOverlays = [];
  var serveIds = [iid];
  if (Array.isArray(item.secretAreas) && item.secretAreas.length) {
    item.secretAreas.forEach(function (sa) {
      if (!sa || !sa.data) return;
      var oid = uid();
      if (!imgPut(oid, sa.data)) return;
      var wasRevealed = !!prevOvById[sa.id];
      var ovObj = {
        id: String(sa.id || uid()),
        name: String(sa.name || "隐藏区域"),
        imgId: oid,
        x: +sa.x || 0,
        y: +sa.y || 0,
        w: +sa.w || 0.2,
        h: +sa.h || 0.2,
        revealed: wasRevealed
      };
      nextOverlays.push(ovObj);
      if (wasRevealed) serveIds.push(oid);
    });
  }
  var nextPins = Array.isArray(prev.pins) ? prev.pins.slice() : [];
  var syncedCount = 0;
  if (Array.isArray(item.pins) && item.pins.length && window.COC_MAP) {
    if (replacePins) {
      nextPins = nextPins.filter(function (x) { return !x || String(x.id || "").indexOf("cm_") !== 0; });
    }
    item.pins.forEach(function (rawPin) {
      var np = window.COC_MAP.normalizePin(rawPin);
      if (!np) return;
      var idx = -1;
      for (var i = 0; i < nextPins.length; i++) {
        if (nextPins[i] && nextPins[i].id === np.id) { idx = i; break; }
      }
      if (idx >= 0) nextPins[idx] = np;
      else nextPins.push(np);
      syncedCount += 1;
    });
  }
  var nextSnapZones = (Array.isArray(item.snapZones) && window.COC_MAP && typeof window.COC_MAP.normalizeSnapZone === "function")
    ? item.snapZones.map(window.COC_MAP.normalizeSnapZone).filter(Boolean)
    : (Array.isArray(prev.snapZones) ? prev.snapZones : []);
  loc.map = {
    imgId: iid,
    w: +item.w || 1600,
    h: +item.h || 1000,
    name: item.name || "COC-MAP 底图",
    fog: prev.fog || { enabled: false, ops: [] },
    pins: nextPins,
    overlays: nextOverlays,
    snapZones: nextSnapZones
  };
  if (!hadMap) {
    syncPcTokensAdd((rt.state.investigators || []).map(function (i) { return i && i.id; }), [loc]);
  }
  if (window.COC_MAP && typeof window.COC_MAP.reconcileMapTokens === "function") {
    window.COC_MAP.reconcileMapTokens(loc, rt.state.scenario || {}, { isKp: true });
  }
  return { serveIds: serveIds, overlaysCount: nextOverlays.length, pinsCount: syncedCount, snapZonesCount: nextSnapZones.length };
}

function handleMapPushEvent(p) {
  if (!isKpSide() || !p) return;
  var sc = rt.state.scenario || {};
  sc.locations = sc.locations || [];

  // Mode A: Batch multi-floor push -> mount each floor as a child location under parent building
  if (Array.isArray(p.batchFloors) && p.batchFloors.length) {
    var createParent = p.locId === "__new__";
    var parentLoc = createParent ? null : ((p.locId ? findIn(sc.locations, p.locId) : null) || mapFindLoc(MAP_UI.locId));
    if (!parentLoc) {
      parentLoc = {
        id: uid(),
        parent: null,
        refs: [],
        name: (p.name || "多楼层建筑").replace(/\.[a-z0-9]+$/i, ""),
        desc: "",
        secret: "",
        revealed: true,
        lines: []
      };
      sc.locations.push(parentLoc);
    }
    var allServeIds = [];
    var pushedFloors = 0;
    var activeChildId = null;
    p.batchFloors.forEach(function (fl) {
      if (!fl || !fl.data) return;
      var fname = String(fl.floorName || fl.name || "楼层").replace(/\.[a-z0-9]+$/i, "");
      var child = null;
      for (var i = 0; i < sc.locations.length; i++) {
        var cand = sc.locations[i];
        if (cand && cand.parent === parentLoc.id && cand.name === fname) { child = cand; break; }
      }
      if (!child) {
        child = {
          id: uid(),
          parent: parentLoc.id,
          refs: [],
          name: fname,
          desc: "",
          secret: "",
          revealed: !!parentLoc.revealed,
          lines: []
        };
        sc.locations.push(child);
      }
      var res = applyPushedMapToLoc(child, fl, !!p.replacePins);
      if (res) {
        pushedFloors += 1;
        allServeIds = allServeIds.concat(res.serveIds);
        if (fl.isActive || !activeChildId) activeChildId = child.id;
      }
    });
    if (!pushedFloors) {
      flashChip("图片存储空间不足，未能接收多楼层批量推送", true);
      return;
    }
    MAP_UI.locId = activeChildId || parentLoc.id;
    save(); renderAll(); publishNow();
    if (rt.NET.online && allServeIds.length) serveImgs(allServeIds);
    flashChip("🏢 已批量接收 " + pushedFloors + " 个楼层底图到「" + (parentLoc.name || "建筑") + "」（可在顶部楼层栏一键切层）");
    return;
  }

  // Mode B: Single map push (with optional reverse-sync of overworld landmarks to child locations)
  if (!p.data) return;
  if (imgUsedBytes() + p.data.length > IMG_BUDGET) {
    flashChip("图片存储已满，无法接收来自 COC-MAP 的底图", true);
    return;
  }
  var createNew = p.locId === "__new__";
  var loc = createNew ? null : ((p.locId ? findIn(sc.locations, p.locId) : null) || mapFindLoc(MAP_UI.locId) || sc.locations[0]);
  if (!loc) {
    loc = { id: uid(), parent: null, refs: [], name: (p.name || "场景地图").replace(/\.[a-z0-9]+$/i, ""), desc: "", secret: "", revealed: false, lines: [] };
    sc.locations.push(loc);
  }
  var applied = applyPushedMapToLoc(loc, p, !!p.replacePins);
  if (!applied) return;

  var createdChildren = 0;
  var linkedChildren = 0;
  if (Array.isArray(p.childLocations) && p.childLocations.length && loc.map) {
    p.childLocations.forEach(function (lm) {
      if (!lm || !lm.name) return;
      var lname = String(lm.name).trim();
      if (!lname) return;
      var existing = null;
      for (var i = 0; i < sc.locations.length; i++) {
        var c = sc.locations[i];
        if (c && c.parent === loc.id && c.name === lname) { existing = c; break; }
      }
      if (!existing) {
        existing = {
          id: uid(),
          parent: loc.id,
          refs: [],
          name: lname,
          desc: lm.desc || "",
          secret: "",
          revealed: lm.revealed !== false,
          lines: []
        };
        sc.locations.push(existing);
        createdChildren += 1;
      }
      if (window.COC_MAP) {
        var pinId = String(lm.id || ("cm_loc_" + existing.id));
        var drillPin = window.COC_MAP.normalizePin({
          id: pinId,
          kind: "loc",
          refId: existing.id,
          x: lm.x,
          y: lm.y,
          label: lname,
          icon: "📍",
          color: "#c8a24b",
          hidden: lm.revealed === false,
          kpNote: lm.desc || "",
          secretGroup: lm.secretGroup || ""
        });
        if (drillPin) {
          var pidx = -1;
          for (var j = 0; j < loc.map.pins.length; j++) {
            var curPin = loc.map.pins[j];
            if (curPin && (curPin.id === drillPin.id || (curPin.kind === "loc" && curPin.refId === existing.id))) {
              pidx = j;
              break;
            }
          }
          if (pidx >= 0) loc.map.pins[pidx] = drillPin;
          else loc.map.pins.push(drillPin);
          linkedChildren += 1;
        }
      }
    });
  }

  MAP_UI.locId = loc.id;
  save(); renderAll(); publishNow();
  if (rt.NET.online) serveImgs(applied.serveIds);
  var bits = [];
  if (applied.overlaysCount) bits.push(applied.overlaysCount + " 个隐藏区域开关");
  if (applied.snapZonesCount) bits.push(applied.snapZonesCount + " 个棋子吸附区");
  if (applied.pinsCount) bits.push(applied.pinsCount + " 个标记");
  if (createdChildren) bits.push("新建 " + createdChildren + " 个子地点");
  else if (linkedChildren) bits.push("绑定 " + linkedChildren + " 个下钻地点");
  flashChip("🗺 已接收 COC-MAP 推送底图到「" + (loc.name || "地点") + "」" + (bits.length ? "（含 " + bits.join("、") + "）" : ""));
}

function onProjectedMapChanged(locId) {
  if (!locId || isKpSide()) return;
  var loc = mapFindLoc(locId);
  if (!loc || !loc.map || !loc.map.imgId) return;
  MAP_UI.locId = locId;
  if (bcPending()) { if (rt.bumpUnread) rt.bumpUnread("map", 1); flashChip("🗺 KP 投放了地图「" + (loc.name || "地图") + "」（检定结束后可前往查看）"); return; }
  var ae = document.activeElement;
  if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || "")) {
    if (rt.bumpUnread) rt.bumpUnread("map", 1);
    flashChip("🗺 KP 投放了地图「" + (loc.name || "地图") + "」（可切到「🗺 地图」页查看）");
    renderMapView(true);
    return;
  }
  if (rt.MODE === "ob") {
    if (!isMapOpen() && rt.bumpUnread) rt.bumpUnread("map", 1);
    renderMapView(true);
    if (rt.ob && rt.ob.renderObWatch) rt.ob.renderObWatch();
    flashChip("🗺 守密人投放了地图「" + (loc.name || "地图") + "」（点左下角「🗺 互动地图」查看）");
    return;
  }
  app.mapFloatToggle(true);
  flashChip("🗺 守密人投放了地图「" + (loc.name || "地图") + "」");
}

function renderMapFloorBar(curLoc) {
  var bar = $("mapFloorBar");
  if (!bar) return;
  if (!curLoc || !window.COC_MAP || typeof window.COC_MAP.resolveSiblingFloors !== "function") {
    bar.style.display = "none";
    bar.innerHTML = "";
    return;
  }
  var sc = rt.state.scenario || {};
  var res = window.COC_MAP.resolveSiblingFloors(curLoc, sc.locations || [], isKpSide());
  if (!res || res.mode === "none" || !res.floors.length) {
    bar.style.display = "none";
    bar.innerHTML = "";
    return;
  }
  var label = res.mode === "siblings" ? "🏢 同级楼层 / 区域：" : "🏢 下级楼层 / 区域：";
  bar.style.display = "flex";
  bar.innerHTML = '<span class="dim" style="font-size:12px">' + label + '</span>' +
    res.floors.map(function (fl) {
      var on = fl.id === curLoc.id;
      var has = !!(fl.map && fl.map.imgId);
      var sec = (isKpSide() && !fl.revealed) ? " 🔒" : "";
      return '<button type="button" class="map-floor-pill' + (on ? " on" : "") + '" onclick="app.mapSelectLoc(\'' + fl.id + '\')" title="一键切换到「' + esc(fl.name || "楼层") + '」">' +
        (has ? "🗺 " : "") + esc(fl.name || "未命名") + sec + '</button>';
    }).join("");
}

function renderMapCrumb(curLoc) {
  var box = $("mapCrumb"); if (!box) return;
  if (!curLoc) {
    box.innerHTML = '<span class="dim">🗺 尚未选择地点地图</span>';
    return;
  }
  var chain = locChain(curLoc.id);
  box.innerHTML = chain.map(function (l, idx) {
    var has = !!(l.map && l.map.imgId);
    var active = idx === chain.length - 1;
    var clickable = isKpSide() || has;
    return (idx > 0 ? '<span class="dim">/</span>' : '') +
      '<span class="chip' + (active ? ' on' : '') + '" style="' + (clickable ? 'cursor:pointer' : 'opacity:.6') + '"' +
      (clickable ? (' onclick="app.mapSelectLoc(\'' + l.id + '\')"') : '') + '>' +
      (has ? '🗺 ' : '') + esc(l.name || "（无名）") + '</span>';
  }).join("");
}

function renderMapQuickAdds(curLoc) {
  if (!isKpSide()) return;
  var sc = rt.state.scenario || {};
  var pcSel = $("mapAddPcSel");
  if (pcSel) {
    pcSel.innerHTML = '<option value="">+ 调查员</option>' + roster().map(function (i) {
      return '<option value="' + i.id + '">' + esc(invLabel(i)) + "</option>";
    }).join("");
  }
  var pick = pickProj(null);
  var npcSel = $("mapAddNpcSel");
  if (npcSel) {
    var npcs = pick.n.slice().sort(function (a, b) { return (b.pub ? 1 : 0) - (a.pub ? 1 : 0); });
    npcSel.innerHTML = '<option value="">+ NPC</option>' + npcs.map(function (n) {
      return '<option value="' + n.id + '">' + esc(n.name || "无名NPC") + npcHtag(n) + (n.pub ? "" : " ·未公开") + "</option>";
    }).join("");
  }
  var locSel = $("mapAddLocSel");
  if (locSel) {
    var locs = (sc.locations || []).filter(function (l) { return !curLoc || l.id !== curLoc.id; });
    locs.sort(function (a, b) {
      var ac = (curLoc && a.parent === curLoc.id) ? 1 : 0;
      var bc = (curLoc && b.parent === curLoc.id) ? 1 : 0;
      if (ac !== bc) return bc - ac;
      return (b.revealed ? 1 : 0) - (a.revealed ? 1 : 0);
    });
    locSel.innerHTML = '<option value="">+ 子地点</option>' + locs.map(function (l) {
      var isChild = curLoc && l.parent === curLoc.id;
      return '<option value="' + l.id + '">' + (isChild ? "↳ " : "") + esc(l.name || "无名地点") + (l.map && l.map.imgId ? " 🗺" : "") + (l.revealed ? "" : " ·未公开") + "</option>";
    }).join("");
  }
  var clueSel = $("mapAddClueSel");
  if (clueSel) {
    var clues = pick.c.slice().sort(function (a, b) { return (b.pub ? 1 : 0) - (a.pub ? 1 : 0); });
    clueSel.innerHTML = '<option value="">+ 线索</option>' + clues.map(function (c) {
      return '<option value="' + c.id + '">' + esc(c.name || "无名线索") + (c.pub ? "" : " ·未公开") + "</option>";
    }).join("");
  }
}

function renderMapToolButtons(curLoc) {
  var fogOn = !!(curLoc && curLoc.map && curLoc.map.fog && curLoc.map.fog.enabled);
  var sw = $("mapFogSw"); if (sw) sw.checked = fogOn;
  var ft = $("mapFogTools"); if (ft) ft.style.display = fogOn ? "inline-flex" : "none";
  if (!fogOn && MAP_UI.tool.indexOf("fog_") === 0) {
    MAP_UI.tool = "select";
    if (MAP_UI.board) MAP_UI.board.setTool("select");
  }
  ["select", "ping", "doodle", "fog_reveal_rect", "fog_reveal_brush", "fog_hide_rect"].forEach(function (t) {
    var b = $("mt_" + t);
    if (b) b.classList.toggle("on", MAP_UI.tool === t);
  });
  var szBtn = $("mt_snapzones");
  if (szBtn) {
    szBtn.classList.toggle("on", !!MAP_UI.showSnapZones);
    szBtn.classList.toggle("ghost", !MAP_UI.showSnapZones);
  }
  var plBtn = $("plDoodleBtn");
  if (plBtn) {
    var onDoodle = MAP_UI.tool === "doodle";
    plBtn.classList.toggle("ghost", !onDoodle);
    plBtn.textContent = onDoodle ? "✏ 涂鸦中（点此切回拖动）" : "✏ 临时战术涂鸦";
  }
  renderPlDoodlePalette();
}

function renderMapInspector() {
  var box = $("mapInspector"); if (!box) return;
  var curLoc = mapFindLoc(MAP_UI.locId);
  var map = curLoc && curLoc.map && curLoc.map.imgId ? curLoc.map : null;

  if (!curLoc) {
    box.innerHTML = isKpSide()
      ? '<div class="row" style="align-items:center"><span class="dim">还没有任何地点，先建一个顶层地点（例如「阿卡姆大地图」或「旧教堂一层」）再导入底图。</span><button class="sm" onclick="app.mapCreateFirstLoc()">+ 新建「大地图」地点</button></div>'
      : '<div class="dim">守密人还没有公开带地图的地点。等守密人公开或投放地图后，这里会自动显示。</div>';
    return;
  }
  if (!map) {
    box.innerHTML = isKpSide()
      ? '<div class="dim">当前地点「<b>' + esc(curLoc.name || "无名") + '</b>」还没有底图。点右上角 <b>📤 导入底图</b> 即可上传（支持模组原图或 COC-MAP 导出的 PNG），导入后即可摆放角色/NPC/子地点/线索/状态标记并直推给玩家。</div>'
      : '<div class="dim">该地点暂无互动地图。</div>';
    return;
  }

  var pins = map.pins || [];
  var sel = MAP_UI.selectedPinId ? pins.filter(function (p) { return p.id === MAP_UI.selectedPinId; })[0] : null;
  if (!sel) MAP_UI.selectedPinId = null;

  if (!isKpSide()) {
    if (!sel) {
      if (!pins.length) {
        box.innerHTML = '<div class="dim">当前地图暂无可见标记；滚轮可缩放、拖动可平移。</div>';
        return;
      }
      box.innerHTML = '<div class="map-pin-list"><span class="dim">图上标记（点一下定位/查看）：</span>' +
        pins.map(function (p) {
          var m = mapResolvePinMeta(p);
          var zTag = p.zoneName ? (' · 📍' + p.zoneName) : '';
          return '<span class="map-pin-pill" onclick="app.mapFocusPin(\'' + p.id + '\')">' + esc((p.icon || "") + " " + (m.text || p.label || "标记")) + (p.status ? (' · ' + esc(p.status)) : '') + esc(zTag) + '</span>';
        }).join("") + '</div>';
      return;
    }
    var meta = mapResolvePinMeta(sel);
    var detailHtml = "";
    var pProj = publicProject();
    if (sel.kind === "clue" && sel.refId) {
      var cl = findIn(pProj.clues || [], sel.refId);
      if (cl) {
        detailHtml = '<div style="margin-top:6px;white-space:pre-wrap">' + esc(cl.text || "（暂无正文）") + '</div>' +
          imgBlock("clue", cl.id, cl.imgs, false) +
          '<div style="margin-top:6px"><button class="sm ghost" onclick="app.jmp(\'exp\',\'c\',\'' + cl.id + '\')">在「地点 · 见闻」中查看 ▸</button></div>';
      }
    } else if (sel.kind === "npc" && sel.refId) {
      var np = findIn(pProj.npcs || [], sel.refId);
      if (np) {
        detailHtml = '<div class="dim" style="margin-top:4px">' + esc(np.role || "") + '</div>' +
          imgBlock("npc", np.id, np.imgs, false) +
          '<div style="margin-top:6px"><button class="sm ghost" onclick="app.jmp(\'exp\',\'n\',\'' + np.id + '\')">查看此 NPC ▸</button></div>';
      }
    } else if (sel.kind === "loc" && sel.refId) {
      var lc = findIn(pProj.locations || [], sel.refId);
      if (lc) {
        detailHtml = '<div style="margin-top:6px;white-space:pre-wrap">' + esc(lc.desc || "（暂无公开描述）") + '</div>' +
          (lc.map && lc.map.imgId
            ? '<div style="margin-top:6px"><button class="sm" onclick="app.mapDrillTo(\'' + lc.id + '\')">🗺 进入此子地点内部地图 ▸</button> <span class="dim" style="font-size:11px">（也可直接在图上双击进入）</span></div>'
            : '<div class="dim" style="margin-top:6px;font-size:12px">（守密人暂未下发此地点的内部地图）</div>') +
          '<div style="margin-top:6px"><button class="sm ghost" onclick="app.jmp(\'exp\',\'l\',\'' + lc.id + '\')">在「地点 · 见闻」中查看 ▸</button></div>';
      }
    } else if (sel.kind === "pc" && sel.refId) {
      var inv = findInv(sel.refId);
      if (inv) {
        var dv = derived(inv);
        detailHtml = '<div class="dim" style="margin-top:4px">' + esc(inv.occupation || "") + ' · HP ' + ((inv.hp && inv.hp.cur) || 0) + '/' + dv.hpMax + ' · SAN ' + ((inv.san && inv.san.cur) || 0) + (inv.status && inv.status.dead ? ' · 💀 已死亡' : '') + '</div>';
      }
    }
    var pinCustomRefsHtml = (Array.isArray(sel.refs) && sel.refs.length)
      ? '<div class="map-pin-card-refs" style="margin-top:8px"><span class="dim" style="font-size:12px">🔗 KP 跳转引用：</span>' +
          sel.refs.map(function (r) {
            var ri = refInfo(r, pProj);
            if (!ri || !ri.ok) return "";
            var lbl = ri.kind + "：" + ri.label;
            return '<button type="button" class="map-pin-ref-chip" onclick="app.jmp(\'exp\',\'' + r.t + '\',\'' + r.id + '\')">' + esc(lbl) + ' ▸</button>';
          }).join("") +
        '</div>'
      : '';
    var plOwnList = canAct() ? plPinRefsGet(curLoc.id, sel.id) : [];
    var plOwnRefsHtml = canAct()
      ? '<div class="map-pin-card-refs" style="margin-top:8px"><span class="dim" style="font-size:12px">✎ 我的私有跳转（仅自己可见）：</span>' +
          plOwnList.map(function (r, idx) {
            var ri = refInfo(r, pProj);
            if (!ri || !ri.ok) return "";
            var lbl = ri.kind + "：" + ri.label;
            return '<span class="map-pin-ref-chip own">' +
              '<span onclick="app.jmp(\'exp\',\'' + r.t + '\',\'' + r.id + '\')">✎ ' + esc(lbl) + ' ▸</span>' +
              '<button type="button" class="map-pin-ref-del" title="移除我的跳转" onclick="app.mapPlPinDelRef(\'' + sel.id + '\',' + idx + ')">×</button>' +
            '</span>';
          }).join("") +
          '<select style="width:auto;min-width:180px;min-height:28px;padding:2px 8px;font-size:12px;border-style:dashed;border-color:#63c7a6" onchange="app.mapPlPinAddRef(\'' + sel.id + '\',this.value);this.value=\'\'">' +
            pickOptHtml(pubPick(pProj, null), '<option value="">+ 添加我的跳转（仅自己可见）…</option>') +
          '</select>' +
        '</div>'
      : '';
    var plCanLock = canAct() && sel.kind === "pc";
    var plLocTxt = formatPinLocationText(sel);
    var plLocBadge = plLocTxt
      ? (sel.zoneName
          ? '<button type="button" class="tag" style="cursor:pointer;border-color:rgba(200,162,75,0.65);color:#f5dc96;background:rgba(200,162,75,0.14)" onclick="app.mapFlashZone(\'' + esc(sel.zoneId || "") + '\',\'' + esc(sel.zoneName) + '\')" title="点击高亮此位置范围与同区角色">📍 位置：' + esc(plLocTxt) + ' ✦</button>'
          : '<span class="tag" style="border-color:rgba(200,162,75,0.55);color:#f5dc96">📍 位置：' + esc(plLocTxt) + '</span>')
      : '';
    box.innerHTML = '<div class="row" style="align-items:center;gap:6px;flex-wrap:wrap"><b>' + esc((sel.icon || "") + " " + (meta.text || sel.label || "标记")) + '</b>' +
      plLocBadge +
      (sel.status ? '<span class="tag">' + esc(sel.status) + '</span>' : '') +
      (sel.locked ? '<span class="tag" style="border-color:#f2cf74;color:#ffe699">🔒 已锁定</span>' : (plCanLock ? '<span class="tag">✋ 可拖动</span>' : '')) +
      '<div class="spacer"></div>' +
      (plCanLock ? '<button class="sm' + (sel.locked ? '' : ' ghost') + '" onclick="app.mapPinToggleLock(\'' + sel.id + '\')" title="调查员棋子由 KP 与 PL 共享锁定/解锁">' + (sel.locked ? '🔓 解锁棋子' : '🔒 锁定棋子') + '</button>' : '') +
      '<button class="sm ghost" onclick="app.mapFocusPin(null)">关闭详情</button></div>' + detailHtml + pinCustomRefsHtml + plOwnRefsHtml;
    bindImgs(box);
    return;
  }

  /* KP Inspector */
  var overlays = Array.isArray(map.overlays) ? map.overlays : [];
  var ovHtml = overlays.length
    ? '<div style="margin-bottom:10px;padding:8px 10px;border:1px solid rgba(186,134,255,0.45);border-radius:8px;background:rgba(98,58,158,0.12)">' +
        '<div style="font-size:12px;color:#e6d0ff;font-weight:600;margin-bottom:6px">🔒 隐藏区域 / 密室开关（未开启时 PL 看不到任何提示与黑雾）</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px">' +
          overlays.map(function (ov) {
            return '<div style="display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border-radius:7px;border:1px solid ' +
              (ov.revealed ? 'rgba(111,227,176,0.55);background:rgba(46,120,86,0.2)' : 'rgba(186,134,255,0.55);background:rgba(30,18,48,0.85)') + '">' +
              '<span style="font-size:12px">' + (ov.revealed ? '✅ 已显现' : '🔒 隐藏中') + ' · <b>' + esc(ov.name || "隐藏区域") + '</b></span>' +
              '<button class="sm' + (ov.revealed ? ' ghost' : '') + '" onclick="app.mapToggleOverlay(\'' + ov.id + '\')">' +
                (ov.revealed ? '重新隐藏' : '✨ 一键显现给 PL') +
              '</button>' +
            '</div>';
          }).join("") +
        '</div>' +
      '</div>'
    : '';

  if (!sel) {
    box.innerHTML = ovHtml + (pins.length
      ? '<div class="map-pin-list"><span class="dim">已放置标记（点击选中编辑，画布上直接拖动位置）：</span>' +
          pins.map(function (p) {
            var m = mapResolvePinMeta(p);
            var zTag = p.zoneName ? (' · 📍' + p.zoneName) : '';
            return '<span class="map-pin-pill' + (m.hidden ? ' hidden' : '') + '" onclick="app.mapFocusPin(\'' + p.id + '\')">' +
              (m.hidden ? '🔒 ' : '') + esc((p.icon || "") + " " + (m.text || p.label || "标记")) + (p.status ? (' · ' + esc(p.status)) : '') + esc(zTag) + '</span>';
          }).join("") + '</div>'
      : '<div class="dim">还没有放置可变元素。使用上方「放置元素」把调查员、NPC、子地点、线索或状态贴纸放到图上，拖动即可调整定位。</div>');
    return;
  }

  var km = mapResolvePinMeta(sel);
  var canFlip = sel.kind === "prop" && (sel.icon === "🔒" || sel.icon === "🚪" || sel.icon === "🕯️" || sel.icon === "🌑");
  var extraAct = "";
  if (sel.kind === "loc" && sel.refId) {
    extraAct += '<button class="sm" onclick="app.mapDrillTo(\'' + sel.refId + '\')">🗺 进入该地点地图 ▸</button>';
  } else if ((sel.kind === "clue" || sel.kind === "npc") && sel.refId) {
    extraAct += '<button class="sm ghost" onclick="app.jmp(\'scn\',\'' + (sel.kind === "clue" ? "c" : "n") + '\',\'' + sel.refId + '\')">跳转剧本条目 ▸</button>';
  }
  var quickIcons = ["🕵️", "👤", "📍", "🔎", "🔒", "🚪", "🕯️", "🌑", "🔥", "🩸", "⚠️", "📦", "👣", "🔮", "💀", "🗝️", "📜", "🏠", "⛪", "🏥"];
  var iconPaletteHtml = '<div class="row" style="gap:4px;margin-top:6px;flex-wrap:wrap;align-items:center">' +
    '<span class="dim" style="font-size:11px">一键换小图标：</span>' +
    quickIcons.map(function (ic) {
      var active = sel.icon === ic;
      return '<button type="button" class="sm' + (active ? '' : ' ghost') + '" style="padding:2px 6px;min-height:24px;font-size:13px" onclick="app.mapPinField(\'' + sel.id + '\',\'icon\',\'' + ic + '\')">' + ic + '</button>';
    }).join("") +
  '</div>';
  var pinRefsList = Array.isArray(sel.refs) ? sel.refs : [];
  var pinRefsHtml = '<div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap;align-items:center">' +
    '<span class="dim" style="font-size:12px">🔗 跳转引用（线索 / 地点 / NPC）：</span>' +
    pinRefsList.map(function (r, idx) {
      var ri = refInfo(r, rt.state.scenario || {});
      var isPriv = r.pub === false;
      var waitTarget = !isPriv && !kpRefTargetStatus(r.t, r.id).isPub;
      var lbl = (ri ? (ri.kind + "：" + ri.label) : (r.t + ":" + r.id));
      var tip = lbl + (isPriv ? "（仅KP可见）" : waitTarget ? "（引用已公开，目标条目尚未公开）" : "（已公开给PL）");
      return '<span class="refpair"><button type="button" class="map-pin-ref-chip' + (isPriv ? ' priv' : '') + '" onclick="app.jmp(\'scn\',\'' + r.t + '\',\'' + r.id + '\')" title="' + esc(tip) + '">' + (isPriv ? "🔒 " : "") + esc(lbl + (waitTarget ? " ·待目标公开" : "")) + ' ▸</button>' +
        '<button type="button" class="sm ghost" style="padding:1px 6px;min-height:22px" title="' + (isPriv ? '一键公开此引用给PL' : '隐藏此引用（仅KP可见）') + '" onclick="app.mapPinToggleRef(\'' + sel.id + '\',' + idx + ')">' + (isPriv ? "👁" : "🔒") + '</button>' +
        '<button type="button" class="sm ghost" style="padding:1px 6px;min-height:22px" title="移除引用" onclick="app.mapPinDelRef(\'' + sel.id + '\',' + idx + ')">×</button></span>';
    }).join("") +
    '<select style="width:auto;min-width:170px;min-height:28px;padding:2px 8px;font-size:12px" onchange="app.mapPinAddRef(\'' + sel.id + '\', this.value); this.value=\'\'">' +
      pickOptHtml(pubPick(rt.state.scenario || {}, curLoc ? curLoc.id : null), '<option value="">+ 挂接线索 / 地点 / NPC 引用…</option>') +
    '</select>' +
  '</div>';

  var kpLocTxt = formatPinLocationText(sel);
  var kpLocBadge = kpLocTxt
    ? (sel.zoneName
        ? '<button type="button" class="tag" style="cursor:pointer;border-color:rgba(200,162,75,0.65);color:#f5dc96;background:rgba(200,162,75,0.14)" onclick="app.mapFlashZone(\'' + esc(sel.zoneId || "") + '\',\'' + esc(sel.zoneName) + '\')" title="点击在地图上高亮该位置范围并点名同区全员">📍 位置：' + esc(kpLocTxt) + ' ✦</button>'
        : '<span class="tag" style="border-color:rgba(200,162,75,0.55);color:#f5dc96">📍 位置：' + esc(kpLocTxt) + '</span>')
    : '';
  box.innerHTML =
    '<div class="row" style="align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px">' +
      '<b>编辑标记：' + esc(km.text || sel.label || "标记") + '</b>' +
      kpLocBadge +
      (sel.locked ? '<span class="tag" style="border-color:#f2cf74;color:#ffe699">🔒 已锁定</span>' : '<span class="tag">✋ 可拖动</span>') +
      (km.hidden
        ? '<span class="tag" style="border-color:#c084fc;color:#e9d5ff;background:rgba(168,85,247,0.16)">🟣 未公开（仅 KP）</span>'
        : '<span class="tag" style="border-color:#4ee09e;color:#bbf7d0;background:rgba(34,197,94,0.16)">🟢 已公开（PL 可见）</span>') +
      '<div class="spacer"></div>' +
      '<button class="sm' + (sel.locked ? '' : ' ghost') + '" onclick="app.mapPinToggleLock(\'' + sel.id + '\')" title="锁定后无法被拖动，可随时解锁（调查员棋子 KP 与 PL 均可操作）">' + (sel.locked ? '🔓 解锁位置' : '🔒 锁定位置') + '</button>' +
      (canFlip ? '<button class="sm" onclick="app.mapPinToggleProp(\'' + sel.id + '\')">🔄 切换开关状态</button>' : '') +
      '<button class="sm ghost" onclick="app.mapPinToggleHide(\'' + sel.id + '\')">' + (sel.hidden ? '👁 公开棋子' : '↩ 收回棋子') + '</button>' +
      extraAct +
      '<button class="sm danger ghost" onclick="app.mapPinDelete(\'' + sel.id + '\')">删除标记</button>' +
      '<button class="sm ghost" onclick="app.mapFocusPin(null)">取消选中</button>' +
    '</div>' +
    '<div class="map-insp-grid">' +
      '<div><label>显示文字（留空跟随条目名）</label><input value="' + esc(sel.label || "") + '" onchange="app.mapPinField(\'' + sel.id + '\',\'label\',this.value)"></div>' +
      '<div><label>状态徽章（如 上锁/已开/起火）</label><input value="' + esc(sel.status || "") + '" onchange="app.mapPinField(\'' + sel.id + '\',\'status\',this.value)"></div>' +
      '<div style="max-width:96px"><label>图标</label><input value="' + esc(sel.icon || "") + '" onchange="app.mapPinField(\'' + sel.id + '\',\'icon\',this.value)"></div>' +
      '<div style="flex:2"><label>🔒 KP 私有备注（绝不下发给玩家）</label><input value="' + esc(sel.kpNote || "") + '" placeholder="如：门后有陷阱，聆听困难可察觉" onchange="app.mapPinField(\'' + sel.id + '\',\'kpNote\',this.value)"></div>' +
    '</div>' + iconPaletteHtml + pinRefsHtml;
}

function renderMapCombatBar() {
  var bar = $("mapCombatBar");
  if (!bar) return;
  var cv = rt.cview ? rt.cview() : null;
  if (!cv || !cv.on || !Array.isArray(cv.units) || !cv.units.length) {
    bar.style.display = "none";
    bar.innerHTML = "";
    return;
  }
  var actUid = rt.cuActive ? rt.cuActive(cv.units) : null;
  var actUnit = actUid ? cv.units.filter(function (u) { return u && u.u === actUid; })[0] : null;
  var actFac = actUnit && rt.cuFactionInfo ? rt.cuFactionInfo(actUnit) : null;
  var actNameHtml = actUnit
    ? '<span class="cb-nm has-faction" style="background:' + actFac.bg + ';border-color:' + actFac.border + ';color:' + actFac.text + '"><span style="color:' + actFac.color + '">🚩</span>' + esc(rt.cuNameOf ? rt.cuNameOf(actUnit) : actUnit.name) + '</span>'
    : '<span class="dim">本轮已全部行动</span>';

  var rightAct = "";
  if (isKpSide()) {
    if (actUnit) {
      rightAct = '<button type="button" class="sm" onclick="app.cbToggleDone(\'' + esc(actUnit.u) + '\')" title="标记当前行动者已行动，切到下一位">✔ 行动完毕 ▸</button>';
    }
    rightAct += '<button type="button" class="sm ghost" onclick="app.cbNext()">下一轮</button>';
  } else if (canAct() && rt.myOwnInvList) {
    var ml = rt.myOwnInvList();
    var me = ml.filter(function (i) { return i.onstage; })[0] || ml[0];
    var mine = me ? cv.units.filter(function (u) { return u.k === "inv" && u.ref === me.id; })[0] : null;
    if (mine && rt.cuFactionInfo && rt.cuFactionOptHtml) {
      var mf = rt.cuFactionInfo(mine);
      rightAct = '<span class="dim" style="font-size:11.5px">我的阵营：</span>' +
        '<select class="cb-faction-sel" style="border-color:' + mf.border + ';background:' + mf.bg + ';color:' + mf.text + '" onchange="app.cbPlSetFaction(this.value)" title="随时切换你的阵营">' +
        rt.cuFactionOptHtml(mf.key) + '</select>' +
        '<button type="button" class="sm ghost" onclick="app.cbDone()">' + (mine.done ? '↺ 未行动' : '✔ 我已行动') + '</button>';
    }
  }

  bar.style.display = "flex";
  bar.innerHTML = '<span style="font-weight:700;color:var(--gold2)">⚔ 战斗第 ' + (cv.round || 1) + ' 轮</span>' +
    '<span class="dim">当前行动：</span>' + actNameHtml +
    '<div class="spacer"></div>' + rightAct;
}

function renderMapRosterSide() {
  var side = $("mapRosterSide");
  if (!side) return;
  if (!window.COC_MAP || typeof window.COC_MAP.collectAllTokensDirectory !== "function") {
    side.style.display = "none";
    return;
  }
  side.style.display = "";
  var sc = rt.state.scenario || {};
  var locs = isKpSide() ? (sc.locations || []) : mapVisibleLocations();
  var mode = MAP_UI.rosterMode === "room" ? "room" : "pub";
  var dir = window.COC_MAP.collectAllTokensDirectory(locs, {
    isKp: isKpSide(),
    resolvePinMeta: function (p) { return mapResolvePinMeta(p); }
  });
  var pubList = dir.publicItems || [];
  var privList = dir.privateItems || [];

  function rowHtml(it, isPub, compactLoc) {
    var active = (it.locId === MAP_UI.locId && it.pinId === MAP_UI.selectedPinId);
    var reason = "";
    if (!isPub) {
      if (it.locHidden) reason = " · 地图未公开";
      else if (it.entityHidden) reason = " · 条目未公开";
    }
    var cm = mapCombatMetaFor(it.kind, it.refId);
    var flagDot = (cm && cm.factionColor) ? ('<span style="color:' + cm.factionColor + '" title="阵营：' + esc(cm.factionName) + '">🚩</span>') : '';
    var kpBtn = "";
    if (isKpSide()) {
      if (isPub) {
        kpBtn = '<div class="map-roster-act"><button type="button" class="sm ghost" title="收回该公开棋子（对玩家隐藏）" onclick="event.stopPropagation();app.mapSetPinHidden(\'' + esc(it.locId) + '\',\'' + esc(it.pinId) + '\',true)">↩ 收回</button></div>';
      } else {
        kpBtn = '<div class="map-roster-act"><button type="button" class="sm ghost" title="' + (it.pinHidden ? '公开该棋子给玩家' : '该棋子因关联条目或地图未公开而隐藏，点击定位') + '" onclick="event.stopPropagation();' +
          (it.pinHidden
            ? ('app.mapSetPinHidden(\'' + esc(it.locId) + '\',\'' + esc(it.pinId) + '\',false)')
            : ('app.mapJumpToPin(\'' + esc(it.locId) + '\',\'' + esc(it.pinId) + '\')')) +
          '">' + (it.pinHidden ? '👁 公开' : '定位') + '</button></div>';
      }
    }
    var pubPill = (isKpSide() && compactLoc)
      ? (isPub ? '<span style="color:#7ef5bd;font-size:10.5px">●公</span>' : '<span style="color:#e2c2ff;font-size:10.5px">●隐</span>')
      : '';
    return '<div class="map-roster-item' + (active ? ' on' : '') + '" onclick="app.mapJumpToPin(\'' + esc(it.locId) + '\',\'' + esc(it.pinId) + '\')" title="点击跳转到「' + esc(it.locName) + '」并定位该棋子">' +
      '<div class="map-roster-main">' +
        '<div class="map-roster-name">' +
          flagDot + '<span>' + esc(it.icon) + '</span>' +
          '<span>' + esc(it.name) + '</span>' +
          pubPill +
          (it.locked ? '<span title="已锁定">🔒</span>' : '') +
        '</div>' +
        (compactLoc
          ? (reason ? '<div class="map-roster-meta">' + esc(reason.slice(3)) + '</div>' : '')
          : '<div class="map-roster-meta">🗺 ' + esc(it.locName) + ' · ' + esc(it.posLabel) + esc(reason) + '</div>') +
      '</div>' + kpBtn +
    '</div>';
  }

  var headCount = isKpSide()
    ? ('<span class="dim" style="font-size:11px;font-weight:400">公 ' + pubList.length + ' · 隐 ' + privList.length + '</span>')
    : ('<span class="dim" style="font-size:11px;font-weight:400">' + pubList.length + ' 枚</span>');

  var tabsHtml = '<div class="map-roster-tabs">' +
    '<button type="button" class="sm' + (mode === "pub" ? "" : " ghost") + '" onclick="app.mapSetRosterMode(\'pub\')">' + (isKpSide() ? '👁 公/隐分栏' : '👁 全部公开') + '</button>' +
    '<button type="button" class="sm' + (mode === "room" ? "" : " ghost") + '" onclick="app.mapSetRosterMode(\'room\')">📍 按房间分组</button>' +
  '</div>';

  var bodyHtml = "";
  if (mode === "room" && typeof window.COC_MAP.groupTokensByLocation === "function") {
    var groups = window.COC_MAP.groupTokensByLocation(locs, {
      isKp: isKpSide(),
      curLocId: MAP_UI.locId || "",
      resolvePinMeta: function (p) { return mapResolvePinMeta(p); }
    });
    bodyHtml = groups.length ? groups.map(function (g) {
      var pcIdsCsv = (g.pcIds || []).join(",");
      var roomActs = (isKpSide() && g.pcIds && g.pcIds.length)
        ? '<div class="map-room-acts">' +
            '<button type="button" class="sm ghost" onclick="app.mapBroadcastRoom(\'' + esc(g.locId) + '\',\'' + esc(g.zoneName || g.locName) + '\',\'' + esc(pcIdsCsv) + '\',\'check\')" title="只向此房间内的 ' + g.pcIds.length + ' 名调查员发起检定广播">🎲 同区检定(' + g.pcIds.length + ')</button>' +
            '<button type="button" class="sm ghost" onclick="app.mapBroadcastRoom(\'' + esc(g.locId) + '\',\'' + esc(g.zoneName || g.locName) + '\',\'' + esc(pcIdsCsv) + '\',\'san\')" title="只向此房间内的 ' + g.pcIds.length + ' 名调查员发起群体 SanCheck">🌀 同区 SC</button>' +
          '</div>'
        : '';
      return '<div class="map-roster-group ' + (g.offMap ? '' : 'pub') + '">' +
        '<div class="map-roster-ghead" style="cursor:pointer" onclick="app.mapJumpToPin(\'' + esc(g.locId) + '\',\'' + esc(g.items[0] ? g.items[0].pinId : '') + '\')" title="点击跳转到此房间所在地图">' +
          '<span>🗺 ' + esc(g.groupLabel) + '</span><span>' + g.items.length + '</span>' +
        '</div>' +
        roomActs +
        g.items.map(function (it) { return rowHtml(it, it.isPublic, true); }).join("") +
      '</div>';
    }).join("") : '<div class="dim" style="font-size:11.5px;padding:6px">暂无可分组的棋子</div>';
  } else {
    var pubBlock = '<div class="map-roster-group pub">' +
      '<div class="map-roster-ghead"><span>👁 已公开棋子（PL 可见）</span><span>' + pubList.length + '</span></div>' +
      (pubList.length ? pubList.map(function (it) { return rowHtml(it, true, false); }).join("") : '<div class="dim" style="font-size:11.5px">暂无公开棋子</div>') +
    '</div>';
    var privBlock = isKpSide()
      ? '<div class="map-roster-group priv">' +
          '<div class="map-roster-ghead"><span>🔒 未公开棋子（仅 KP 可见）</span><span>' + privList.length + '</span></div>' +
          (privList.length ? privList.map(function (it) { return rowHtml(it, false, false); }).join("") : '<div class="dim" style="font-size:11.5px">暂无未公开棋子</div>') +
        '</div>'
      : '';
    bodyHtml = pubBlock + privBlock;
  }

  var legendHtml = isKpSide()
    ? '<div class="dim" style="font-size:11px;margin-bottom:6px">画布：<span style="color:#7ef5bd">🟢公</span>=公开 · <span style="color:#e2c2ff">🟣隐</span>=仅KP · 🚩=战斗阵营</div>'
    : '<div class="dim" style="font-size:11px;margin-bottom:6px">点击条目直接跳图 · 🚩为战斗阵营小旗</div>';

  side.innerHTML = '<div class="map-roster-head"><span>♟ 棋子位置总览</span>' + headCount + '</div>' +
    tabsHtml + legendHtml +
    '<div class="map-roster-scroll">' + bodyHtml + '</div>';
}

var _reconcilingTokens = false;
function reconcileCurrentMapTokens(curLoc) {
  if (_reconcilingTokens || !isKpSide() || !curLoc || !curLoc.map || !curLoc.map.imgId) return false;
  if (!window.COC_MAP || typeof window.COC_MAP.reconcileMapTokens !== "function") return false;
  _reconcilingTokens = true;
  try {
    var res = window.COC_MAP.reconcileMapTokens(curLoc, rt.state.scenario || {}, { isKp: true });
    if (res && res.changed) {
      save();
      publishNow();
      return true;
    }
  } finally {
    _reconcilingTokens = false;
  }
  return false;
}

function renderMapView(resetFit) {
  var view = $("mapFloatDrawer"); if (!view) return;
  var curLoc = mapEnsureSelection();
  if (isKpSide() && curLoc && curLoc.map && curLoc.map.imgId) {
    reconcileCurrentMapTokens(curLoc);
  }
  var ft = $("mapFloatTitle");
  if (ft) {
    var modeTip = MAP_FLOAT.ui.float ? "拖标题栏移动 · 拽右下角调大小" : "左侧抽屉 · 可点右上角切悬浮窗";
    ft.textContent = curLoc ? ("当前：「" + (curLoc.name || "地图") + "」· " + modeTip) : modeTip;
  }
  var locs = mapVisibleLocations();
  var sel = $("mapLocSel");
  if (sel) {
    sel.innerHTML = locs.length
      ? locs.map(function (l) {
          var has = !!(l.map && l.map.imgId);
          var projTag = (rt.state.scenario && rt.state.scenario.activeMapLocId === l.id) ? " 📺" : "";
          var secTag = (isKpSide() && !l.revealed) ? " 🔒" : "";
          return '<option value="' + l.id + '">' + (has ? "🗺 " : "　 ") + esc(l.name || "（无名地点）") + projTag + secTag + "</option>";
        }).join("")
      : '<option value="">— 暂无地点地图 —</option>';
    if (curLoc) sel.value = curLoc.id;
  }

  renderMapCrumb(curLoc);
  renderMapFloorBar(curLoc);

  var backBtn = $("mapBackParentBtn");
  if (backBtn) {
    var parentLoc = mapResolveParentLoc(curLoc);
    if (parentLoc) {
      backBtn.style.display = "";
      backBtn.textContent = "⬅ 返回「" + (parentLoc.name || "父图") + "」";
      backBtn.title = "返回上一级父地图：" + (parentLoc.name || "父图");
    } else {
      backBtn.style.display = "none";
    }
  }

  var hasMap = !!(curLoc && curLoc.map && curLoc.map.imgId);
  var kpBar = $("mapKpBar"); if (kpBar) kpBar.style.display = (isKpSide() && hasMap) ? "" : "none";
  var plDrawBar = $("mapPlDrawBar"); if (plDrawBar) plDrawBar.style.display = (!isKpSide() && canAct() && hasMap) ? "flex" : "none";
  var rmBtn = $("mapRemoveBtn"); if (rmBtn) rmBtn.style.display = (isKpSide() && hasMap) ? "" : "none";
  var useBtn = $("mapUseLocImgBtn");
  if (useBtn) useBtn.style.display = (isKpSide() && curLoc && (curLoc.imgs || []).length > 0) ? "" : "none";
  var fogWrap = $("mapFogWrap"); if (fogWrap) fogWrap.style.display = (isKpSide() && hasMap) ? "inline-flex" : "none";
  var projBtn = $("mapProjectBtn");
  if (projBtn) {
    var isProj = !!(curLoc && rt.state.scenario && rt.state.scenario.activeMapLocId === curLoc.id);
    projBtn.style.display = (isKpSide() && hasMap) ? "" : "none";
    projBtn.textContent = isProj ? "📺 正在投放中（点击取消）" : "📺 投放给全员";
    projBtn.classList.toggle("ghost", isProj);
  }

  var banner = $("mapProjBanner");
  if (banner) {
    var activeId = rt.state.scenario && rt.state.scenario.activeMapLocId;
    var activeLoc = activeId ? mapFindLoc(activeId) : null;
    if (!isKpSide() && activeLoc && activeLoc.map && activeLoc.map.imgId) {
      banner.style.display = "flex";
      banner.innerHTML = '<span>📺 守密人当前投放地图：<b>' + esc(activeLoc.name || "地图") + '</b></span>' +
        (MAP_UI.locId !== activeLoc.id ? '<button class="sm" onclick="app.mapSelectLoc(\'' + activeLoc.id + '\')">切回投放地图</button>' : '<span class="dim">（你正在查看此图）</span>');
    } else {
      banner.style.display = "none";
    }
  }

  var tip = $("mapStageTip");
  if (tip) {
    tip.textContent = isKpSide()
      ? "滚轮缩放 · 拖空白平移 · 拖棋子自动吸附地点（按住 Alt 自由放位）· 悬浮看内容 · 点击常驻 · 双击进内部图 · 右键指点"
      : "滚轮缩放 · 拖动平移 · 拖调查员棋子自动吸附地点（按住 Alt 自由放位）· 悬浮看内容 · 点击常驻 · 双击进内部图";
  }

  renderMapQuickAdds(curLoc);
  renderMapToolButtons(curLoc);
  renderMapCombatBar();
  renderMapInspector();
  renderMapRosterSide();

  if (MAP_UI.board) {
    MAP_UI.board.setIsKp(isKpSide());
    if (typeof MAP_UI.board.setDoodleStyle === "function") {
      MAP_UI.board.setDoodleStyle(getDoodleColor(), rt.whoSign ? rt.whoSign() : "");
    }
    MAP_UI.board.setMap(hasMap ? curLoc.map : null, !!resetFit);
  }
  renderMapPinPopover();
}

function mapFloatApply() {
  var d = $("mapFloatDrawer"); if (!d) return;
  d.classList.toggle("maximized", !!MAP_FLOAT.max);
  if (!MAP_FLOAT.max && rt.pnlApply) {
    rt.pnlApply(d, MAP_FLOAT.ui);
  } else if (MAP_FLOAT.max) {
    d.style.left = ""; d.style.top = ""; d.style.width = ""; d.style.height = "";
  }
  if (rt.pnlFloatSkin) {
    rt.pnlFloatSkin(!!MAP_FLOAT.ui.float, $("mapFloatBtn"), $("mapFloatHead"), $("mapFloatX"), "🗺 互动地图");
  }
  var mb = $("mapFloatMaxBtn");
  if (mb) mb.textContent = MAP_FLOAT.max ? "❐ 还原" : "⛶ 全屏";
}

app.mapFloatToggle = function (force) {
  var d = $("mapFloatDrawer"); if (!d) return;
  var want = (typeof force === "boolean") ? force : !d.classList.contains("open");
  MAP_FLOAT.open = want;
  if (want) mapFloatApply();
  d.classList.toggle("open", want);
  var btn = $("mapLauncher");
  if (btn) btn.classList.toggle("floating-on", want);
  if (want) {
    if (rt.clearUnread) rt.clearUnread("map");
    renderMapView(true);
    setTimeout(function () {
      if (MAP_UI.board && typeof MAP_UI.board.resize === "function") MAP_UI.board.resize();
    }, 30);
  }
};
app.mapFloat = function () {
  var d = $("mapFloatDrawer"); if (!d) return;
  MAP_FLOAT.max = false;
  if (rt.pnlSeedFromRect) rt.pnlSeedFromRect(d, MAP_FLOAT.ui);
  MAP_FLOAT.ui.float = !MAP_FLOAT.ui.float;
  if (MAP_FLOAT.ui.float) d.classList.add("open");
  mapFloatApply();
  if (rt.pnlUiSave) rt.pnlUiSave(MAP_FLOAT_KEY, MAP_FLOAT.ui);
  renderMapView(false);
  setTimeout(function () {
    if (MAP_UI.board && typeof MAP_UI.board.resize === "function") MAP_UI.board.resize();
  }, 40);
};
app.mapFloatMax = function () {
  var d = $("mapFloatDrawer"); if (!d) return;
  MAP_FLOAT.max = !MAP_FLOAT.max;
  mapFloatApply();
  setTimeout(function () {
    if (MAP_UI.board && typeof MAP_UI.board.resize === "function") MAP_UI.board.resize();
  }, 40);
};
app.mapFloatGrab = function (e) {
  if (MAP_FLOAT.max || !MAP_FLOAT.ui.float) return;
  return rt.pnlGrab ? rt.pnlGrab("mapFloatDrawer", MAP_FLOAT.ui, isMapOpen(), MAP_FLOAT_KEY, e) : undefined;
};
app.mapSetRosterMode = function (mode) {
  MAP_UI.rosterMode = mode === "room" ? "room" : "pub";
  renderMapRosterSide();
};
app.mapBroadcastRoom = function (locId, roomLabel, pcIds, mode) {
  if (!isKpSide() || !rt.openBroadcastForTargets) return;
  var ids = Array.isArray(pcIds) ? pcIds : String(pcIds || "").split(",").filter(Boolean);
  var label = String(roomLabel || "同房间");
  rt.openBroadcastForTargets(ids, {
    mode: mode === "san" ? "san" : "check",
    roomLabel: label,
    note: "【" + label + "】" + (mode === "san" ? "同区理智检定" : "同区检定")
  });
};
app.openLocMap = function (locId) {
  if (locId) MAP_UI.locId = locId;
  MAP_UI.selectedPinId = null;
  app.mapFloatToggle(true);
};
app.mapSelectLoc = function (locId) {
  MAP_UI.locId = locId || null;
  MAP_UI.selectedPinId = null;
  MAP_UI.hoverPinId = null;
  renderMapView(true);
};
app.mapDrillTo = function (locId) {
  mapEnterSubLoc(locId);
};
app.mapGoParent = function () {
  var curLoc = mapFindLoc(MAP_UI.locId);
  var parentLoc = mapResolveParentLoc(curLoc);
  if (!parentLoc) {
    flashChip("当前已经在最顶层地图", true);
    return;
  }
  var idx = (MAP_UI.parentStack || []).lastIndexOf(parentLoc.id);
  if (idx >= 0) MAP_UI.parentStack = MAP_UI.parentStack.slice(0, idx);
  MAP_UI.locId = parentLoc.id;
  MAP_UI.selectedPinId = null;
  MAP_UI.hoverPinId = null;
  renderMapView(true);
  flashChip("⬅ 已返回父图「" + (parentLoc.name || "上级地图") + "」");
};
app.mapCreateFirstLoc = function () {
  if (!isKpSide()) return;
  var sc = rt.state.scenario; sc.locations = sc.locations || [];
  var l = { id: uid(), parent: null, refs: [], name: "大地图", desc: "", secret: "", revealed: true, pubAt: Date.now(), lines: [] };
  sc.locations.push(l);
  MAP_UI.locId = l.id;
  save(); renderAll(); publishNow();
  flashChip("已创建「大地图」地点，点击右上角「📤 导入底图」即可上传图片");
};
app.mapOpenStudio = function () {
  if (!isKpSide()) return;
  if (window.cocDesktop && typeof window.cocDesktop.openMapStudio === "function") {
    window.cocDesktop.openMapStudio().then(function (res) {
      if (res && res.ok) {
        flashChip("🎨 已在浏览器打开制图工坊，绘制完成后可直接点击「直推小工具」");
      } else {
        flashChip((res && res.error) || "无法打开制图工坊", true);
      }
    }).catch(function (err) {
      flashChip("打开制图工坊失败：" + ((err && err.message) || err), true);
    });
    return;
  }
  var base = (typeof rt.NET !== "undefined" && rt.NET.base) ? rt.NET.base : (location.origin && location.origin.indexOf("http") === 0 ? location.origin : "http://127.0.0.1:7788");
  window.open(String(base).replace(/\/+$/, "") + "/map-studio/", "_blank", "noopener");
};
app.mapUploadBase = function (ev) {
  var files = (ev && ev.target && ev.target.files) ? Array.prototype.slice.call(ev.target.files) : [];
  if (ev && ev.target) ev.target.value = "";
  if (!files.length || !isKpSide()) return;
  var f = files[0];
  if (!f || !/^image\//i.test(f.type || "")) { flashChip("请选择图片文件（PNG / JPG / WebP）", true); return; }
  var loc = mapEnsureSelection();
  if (!loc) {
    app.mapCreateFirstLoc();
    loc = mapEnsureSelection();
  }
  fileToImg(f, { maxSide: 2400, quality: 0.88 }).then(function (r) {
    if (imgUsedBytes() + r.data.length > IMG_BUDGET) { flashChip("图片存储空间已满，这张底图没存进来", true); return; }
    var iid = uid();
    if (!imgPut(iid, r.data)) return;
    var hadMap = !!(loc.map && loc.map.imgId);
    var prev = loc.map || { fog: { enabled: false, ops: [] }, pins: [] };
    if (prev.imgId) imgDrop(prev.imgId);
    loc.map = { imgId: iid, w: r.w, h: r.h, name: r.name, fog: prev.fog || { enabled: false, ops: [] }, pins: prev.pins || [] };
    if (!hadMap) {
      syncPcTokensAdd((rt.state.investigators || []).map(function (i) { return i && i.id; }), [loc]);
    }
    save(); renderAll(); publishNow();
    if (rt.NET.online) serveImgs([iid]);
    if (MAP_UI.board) MAP_UI.board.fit();
    flashChip("已为「" + (loc.name || "地点") + "」导入底图（" + r.w + "×" + r.h + "）");
  }).catch(function () { flashChip("底图读取失败", true); });
};
app.mapUseExistingImg = function () {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId);
  if (!loc || !(loc.imgs || []).length) { flashChip("当前地点还没有附图", true); return; }
  var m = loc.imgs[0];
  var data = imgGet(m.id);
  if (!data) { flashChip("图片不在本机缓存中", true); return; }
  var iid = uid();
  if (!imgPut(iid, data)) return;
  var hadMap = !!(loc.map && loc.map.imgId);
  var prev = loc.map || { fog: { enabled: false, ops: [] }, pins: [] };
  if (prev.imgId) imgDrop(prev.imgId);
  loc.map = { imgId: iid, w: m.w || 1600, h: m.h || 1000, name: m.name || "地点底图", fog: prev.fog || { enabled: false, ops: [] }, pins: prev.pins || [] };
  if (!hadMap) {
    syncPcTokensAdd((rt.state.investigators || []).map(function (i) { return i && i.id; }), [loc]);
  }
  save(); renderAll(); publishNow();
  if (rt.NET.online) serveImgs([iid]);
  flashChip("已将地点附图设为地图底图");
};
app.mapRemoveBase = function () {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId);
  if (!loc || !loc.map) return;
  ui.ask("移除「" + (loc.name || "地点") + "」的互动地图？", { title: "移除地图", icon: "🗺", ok: "移除", danger: true,
    tip: "底图、此图上的定位标记与战争迷雾会被一起清除，地点文字与附图不受影响。" }).then(function (yes) {
    if (!yes) return;
    if (loc.map.imgId) imgDrop(loc.map.imgId);
    (loc.map.overlays || []).forEach(function (o) { if (o && o.imgId) imgDrop(o.imgId); });
    loc.map = null;
    if (rt.state.scenario.activeMapLocId === loc.id) rt.state.scenario.activeMapLocId = null;
    MAP_UI.selectedPinId = null;
    save(); renderAll(); publishNow();
    flashChip("已移除此地点的互动地图");
  });
};
app.mapProjectCurrent = function () {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId);
  if (!loc || !loc.map || !loc.map.imgId) { flashChip("请先为当前地点导入底图", true); return; }
  if (rt.state.scenario.activeMapLocId === loc.id) {
    rt.state.scenario.activeMapLocId = null;
    save(); renderMapView(); publishNow();
    flashChip("已取消全房地图投放");
    return;
  }
  var doProject = function () {
    rt.state.scenario.activeMapLocId = loc.id;
    logShow("🗺 守密人投放了地图：「" + esc(loc.name || "无名地点") + "」");
    save(); renderAll(); publishNow();
    if (rt.NET.online) {
      var sids = [loc.map.imgId];
      (loc.map.overlays || []).forEach(function (o) { if (o && o.revealed && o.imgId) sids.push(o.imgId); });
      (loc.map.pins || []).forEach(function (p) {
        if (!p || p.hidden) return;
        var pm = mapResolvePinMeta(p);
        if (pm && pm.avatar && sids.indexOf(pm.avatar) < 0) sids.push(pm.avatar);
      });
      serveImgs(sids);
    }
    flashChip("📺 已将「" + (loc.name || "地点") + "」地图投放给全房间");
  };
  if (!loc.revealed) {
    ui.ask("「" + (loc.name || "地点") + "」目前还是机密状态，投放地图会同时公开此地点给玩家，是否继续？", {
      title: "公开并投放地图", icon: "📺", ok: "公开并投放"
    }).then(function (yes) {
      if (!yes) return;
      revealLocCore(loc.id, { silent: true });
      doProject();
      kpPromptCascadeForRevealed([{ t: "l", id: loc.id, ctxLocId: loc.id }], {
        sourceLabel: "地点：" + (loc.name || "无名地点"),
        ctxLocId: loc.id
      });
    });
  } else {
    doProject();
  }
};
app.mapToggleFog = function (on) {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId);
  if (!loc || !loc.map) return;
  loc.map.fog = loc.map.fog || { enabled: false, ops: [] };
  loc.map.fog.enabled = !!on;
  if (MAP_UI.board) MAP_UI.board.markFogDirty();
  save(); renderMapView(); publishNow();
  flashChip(on ? "🌫 已开启此图的战争迷雾（KP 看到半透明暗幕，玩家看到完全黑幕）" : "已关闭战争迷雾");
};
app.mapSetTool = function (tool) {
  if (!isKpSide() && tool !== "select" && tool !== "doodle") return;
  MAP_UI.tool = tool || "select";
  if (MAP_UI.board) MAP_UI.board.setTool(MAP_UI.tool);
  renderMapToolButtons(mapFindLoc(MAP_UI.locId));
};
app.mapToggleSnapZones = function () {
  if (!isKpSide()) return;
  MAP_UI.showSnapZones = !MAP_UI.showSnapZones;
  if (MAP_UI.board && typeof MAP_UI.board.setShowSnapZones === "function") {
    MAP_UI.board.setShowSnapZones(MAP_UI.showSnapZones);
  }
  renderMapToolButtons(mapFindLoc(MAP_UI.locId));
  flashChip(MAP_UI.showSnapZones ? "🧲 已开启吸附区范围预览（青框为房间/地点吸附区，紫框为未公开密室）" : "已关闭吸附区范围预览");
};
app.mapFlashZone = function (zoneId, zoneName) {
  var curLoc = mapFindLoc(MAP_UI.locId);
  var map = curLoc && curLoc.map && curLoc.map.imgId ? curLoc.map : null;
  if (!map) return;
  var res = (MAP_UI.board && typeof MAP_UI.board.flashZone === "function")
    ? MAP_UI.board.flashZone(zoneId, zoneName)
    : (window.COC_MAP && typeof window.COC_MAP.findCoLocatedPins === "function"
        ? window.COC_MAP.findCoLocatedPins(map, zoneId, zoneName, { isKp: isKpSide() })
        : { label: zoneName || "该区域", pins: [] });
  var names = (res.pins || []).map(function (p) {
    var m = mapResolvePinMeta(p);
    return (m && m.text) || p.label || (p.kind === "pc" ? "调查员" : "NPC");
  });
  if (names.length) {
    flashChip("📍 「" + (res.label || zoneName) + "」内当前共 " + names.length + " 人：" + names.join("、") + "（已在图上高亮）");
  } else {
    flashChip("📍 已在图上高亮「" + (res.label || zoneName) + "」范围");
  }
};
app.mapTogglePlDoodle = function () {
  if (!canAct()) return;
  var next = (MAP_UI.tool === "doodle") ? "select" : "doodle";
  MAP_UI.tool = next;
  if (MAP_UI.board) {
    if (typeof MAP_UI.board.setDoodleStyle === "function") {
      MAP_UI.board.setDoodleStyle(getDoodleColor(), rt.whoSign ? rt.whoSign() : "");
    }
    MAP_UI.board.setTool(next);
  }
  renderMapToolButtons(mapFindLoc(MAP_UI.locId));
  flashChip(next === "doodle" ? "✏ 已开启临时战术涂鸦：在图上直接画线，约 10 秒后自动淡出" : "🖱 已切回拖动/查看模式");
};
app.mapSetDoodleColor = function (hex) {
  if (!canAct() || isKpSide()) return;
  if (!/^#[0-9a-fA-F]{6}$/.test(String(hex || ""))) return;
  MAP_UI.doodleColor = String(hex).toLowerCase();
  try { localStorage.setItem(DOODLE_COLOR_KEY, MAP_UI.doodleColor); } catch (e) {}
  if (MAP_UI.board && typeof MAP_UI.board.setDoodleStyle === "function") {
    MAP_UI.board.setDoodleStyle(MAP_UI.doodleColor, rt.whoSign ? rt.whoSign() : "");
  }
  renderPlDoodlePalette();
};
app.mapClearDoodles = function () {
  if (!canAct()) return;
  if (MAP_UI.board && typeof MAP_UI.board.clearDoodles === "function") MAP_UI.board.clearDoodles();
  if (rt.NET.online) {
    netPost("/event", { room: rt.NET.room, from: rt.NET.id, type: "mpdraw_clear", payload: { locId: MAP_UI.locId || "" } }).catch(function () {});
  }
  flashChip("🧹 已清除当前地图临时涂鸦");
};
app.mapSetBrush = function (v) {
  if (MAP_UI.board) MAP_UI.board.setBrushSize(+v || 0.055);
};
app.mapFogUndo = function () {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId);
  if (!loc || !loc.map || !loc.map.fog || !loc.map.fog.ops.length) return;
  loc.map.fog.ops.pop();
  if (MAP_UI.board) MAP_UI.board.markFogDirty();
  save(); renderMapView(); publishNow();
};
app.mapFogReset = function () {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId);
  if (!loc || !loc.map) return;
  loc.map.fog = { enabled: true, ops: [] };
  if (MAP_UI.board) MAP_UI.board.markFogDirty();
  save(); renderMapView(); publishNow();
  flashChip("🌫 已重新盖满整张图的迷雾");
};
app.mapFogRevealAll = function () {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId);
  if (!loc || !loc.map) return;
  loc.map.fog = { enabled: true, ops: [{ mode: "reveal", shape: "rect", x: 0, y: 0, w: 1, h: 1 }] };
  if (MAP_UI.board) MAP_UI.board.markFogDirty();
  save(); renderMapView(); publishNow();
  flashChip("已擦开整张图的迷雾");
};
function mapDropPos(pins) {
  if (window.COC_MAP && typeof window.COC_MAP.nextOffMapPos === "function") {
    return window.COC_MAP.nextOffMapPos(pins);
  }
  var n = (pins || []).length;
  return { x: 1.075 + (n % 3) * 0.08, y: 0.11 + (Math.floor(n / 3) % 7) * 0.13 };
}
app.mapQuickAdd = function (kind, refId) {
  if (!isKpSide() || !refId) return;
  var loc = mapFindLoc(MAP_UI.locId);
  if (!loc || !loc.map) return;
  loc.map.pins = loc.map.pins || [];
  var pos = mapDropPos(loc.map.pins);
  var pin = { id: "p_" + uid(), kind: kind, refId: refId, x: pos.x, y: pos.y, label: "", icon: "", color: "", status: "", hidden: false, locked: false, kpNote: "" };
  loc.map.pins.push(pin);
  var autoSnapped = false;
  if (kind !== "pc" && window.COC_MAP && typeof window.COC_MAP.reconcileMapTokens === "function") {
    var rec = window.COC_MAP.reconcileMapTokens(loc, rt.state.scenario || {}, { isKp: true });
    autoSnapped = !!(rec && rec.snapped && rec.snapped.indexOf(pin.id) >= 0);
  }
  MAP_UI.selectedPinId = pin.id;
  if (MAP_UI.board) MAP_UI.board.selectPin(pin.id);
  save(); renderMapView(); publishNow();
  if (autoSnapped) {
    flashChip("🧲 该棋子属于当前地图，已自动吸附到「" + (pin.zoneName || loc.name || "对应位置") + "」");
  } else {
    flashChip(kind === "pc"
      ? "♟ 调查员棋子已生成在右侧备选区，请手动拖到地图上吸附定位"
      : "♟ 该棋子不在当前地图范围内，已留在右侧备选区（可手动拖进地图）");
  }
};
app.mapAddProp = function (key) {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId);
  if (!loc || !loc.map) return;
  loc.map.pins = loc.map.pins || [];
  var pos = mapDropPos(loc.map.pins);
  var preset = window.COC_MAP ? window.COC_MAP.PROP_PRESETS.filter(function (x) { return x.key === key; })[0] : null;
  var pin = {
    id: "p_" + uid(), kind: "prop", refId: "", x: pos.x, y: pos.y,
    label: preset ? preset.label : "自定义标记",
    icon: preset ? preset.icon : "📌",
    color: preset ? preset.color : "#c8a24b",
    status: preset ? preset.status : "",
    hidden: false, locked: false, kpNote: ""
  };
  loc.map.pins.push(pin);
  MAP_UI.selectedPinId = pin.id;
  if (MAP_UI.board) MAP_UI.board.selectPin(pin.id);
  save(); renderMapView(); publishNow();
  flashChip("♟ 已生成在地图右侧备选区，直接拖到地图上（放好后可点击锁定）");
};
app.mapPinToggleLock = function (pinId) {
  if (!canAct()) return;
  var loc = mapFindLoc(MAP_UI.locId);
  if (!loc || !loc.map || !Array.isArray(loc.map.pins)) return;
  var pin = loc.map.pins.filter(function (p) { return p && p.id === pinId; })[0];
  if (!pin) return;
  var allowed = window.COC_MAP && typeof window.COC_MAP.canToggleLockPin === "function"
    ? window.COC_MAP.canToggleLockPin(pin, { isKp: isKpSide(), canAct: canAct() })
    : isKpSide();
  if (!allowed) { flashChip("只有守密人可以锁定/解锁此非调查员标记", true); return; }
  pin.locked = !pin.locked;
  save(); renderMapView();
  if (isKpSide()) publishNow();
  if (rt.NET.online) {
    netPost("/event", {
      room: rt.NET.room, from: rt.NET.id, type: "mplock",
      payload: { locId: loc.id, pinId: pin.id, locked: !!pin.locked, ts: Date.now() }
    }).catch(function () {});
  }
  flashChip(pin.locked ? "🔒 已锁定棋子位置（全房同步）" : "🔓 已解锁棋子，可自由拖动（全房同步）");
};
app.mapFocusPin = function (pinId) {
  MAP_UI.selectedPinId = pinId || null;
  if (!pinId) MAP_UI.hoverPinId = null;
  if (MAP_UI.board) MAP_UI.board.selectPin(MAP_UI.selectedPinId);
  renderMapInspector();
  renderMapPinPopover();
};
app.mapPinField = function (pinId, field, val) {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId); if (!loc || !loc.map) return;
  var pin = (loc.map.pins || []).filter(function (p) { return p.id === pinId; })[0]; if (!pin) return;
  pin[field] = String(val || "").trim();
  save(); renderMapView(); publishNow();
};
app.mapPinAddRef = function (pinId, rawVal) {
  if (!isKpSide() || !rawVal) return;
  var parts = String(rawVal).split(":");
  var t = parts[0], id = parts[1];
  if (!/^(c|l|n)$/.test(t) || !id) return;
  var loc = mapFindLoc(MAP_UI.locId); if (!loc || !loc.map) return;
  var pin = (loc.map.pins || []).filter(function (p) { return p.id === pinId; })[0]; if (!pin) return;
  if ((pin.refs || []).some(function (r) { return r && r.t === t && r.id === id; })) {
    flashChip("该图钉已挂接此跳转引用");
    return;
  }
  var pinMeta = mapResolvePinMeta(pin);
  var srcLabel = "地图图钉：" + (pinMeta.text || pin.label || "标记");
  var pinSrcKey = (pin.refId && (pin.kind === "loc" || pin.kind === "clue" || pin.kind === "npc"))
    ? ((pin.kind === "loc" ? "l" : pin.kind === "clue" ? "c" : "n") + ":" + pin.refId)
    : null;
  kpConfirmAddRef({
    sourceLabel: srcLabel,
    sourceKey: pinSrcKey,
    ctxLocId: loc.id,
    t: t,
    id: id
  }, function (isPublic, info, published, keptPriv) {
    pin.refs = Array.isArray(pin.refs) ? pin.refs : [];
    if (!pin.refs.some(function (r) { return r && r.t === t && r.id === id; })) {
      pin.refs.push({ t: t, id: id, pub: !!isPublic });
    }
    save();
    if (published && published.length) renderAll();
    else renderMapView();
    publishNow();
    if (!isPublic) flashChip("🔒 已为图钉建立跳转引用（暂不公开，仅 KP 可见）");
    else if (published && published.length) flashChip("👁 已建立公开图钉引用，并顺带公开 " + published.length + " 项关联内容给 PL");
    else if (keptPriv && keptPriv.length) flashChip("👁 已建立公开图钉引用（关联目标保持暂不公开，待手动公开后生效）");
    else flashChip("👁 已为图钉建立跳转引用并公开给 PL");
  });
};
app.mapPinToggleRef = function (pinId, idx) {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId); if (!loc || !loc.map) return;
  var pin = (loc.map.pins || []).filter(function (p) { return p.id === pinId; })[0];
  if (!pin || !Array.isArray(pin.refs) || !pin.refs[idx]) return;
  var r = pin.refs[idx];
  if (r.pub !== false) {
    r.pub = false;
    save(); renderMapView(); publishNow();
    flashChip("🔒 该图钉跳转引用已设为仅 KP 可见");
    return;
  }
  var pinSrcKey = (pin.refId && (pin.kind === "loc" || pin.kind === "clue" || pin.kind === "npc"))
    ? ((pin.kind === "loc" ? "l" : pin.kind === "clue" ? "c" : "n") + ":" + pin.refId)
    : null;
  kpConfirmPublishExistingRef({
    sourceKey: pinSrcKey,
    ctxLocId: loc.id,
    t: r.t,
    id: r.id
  }, function (published, keptPriv) {
    r.pub = true;
    save();
    if (published && published.length) renderAll();
    else renderMapView();
    publishNow();
    if (published && published.length) flashChip("👁 已公开图钉引用，并顺带公开 " + published.length + " 项关联内容给 PL");
    else if (keptPriv && keptPriv.length) flashChip("👁 已设为公开图钉引用（关联目标保持暂不公开）");
    else flashChip("👁 该图钉跳转引用已公开给 PL");
  });
};
app.mapPinDelRef = function (pinId, idx) {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId); if (!loc || !loc.map) return;
  var pin = (loc.map.pins || []).filter(function (p) { return p.id === pinId; })[0]; if (!pin || !Array.isArray(pin.refs)) return;
  pin.refs.splice(idx, 1);
  save(); renderMapView(); publishNow();
};
app.mapPlPinAddRef = function (pinId, rawVal) {
  if (isKpSide() || !canAct() || !rawVal || !MAP_UI.locId) return;
  var parts = String(rawVal).split(":");
  var t = parts[0], id = parts[1];
  if (!plPinRefsAdd(MAP_UI.locId, pinId, t, id)) return;
  renderMapInspector();
  renderMapPinPopover();
  flashChip("✎ 已添加你的私有跳转（仅自己可见）");
};
app.mapPlPinDelRef = function (pinId, idx) {
  if (isKpSide() || !canAct() || !MAP_UI.locId) return;
  if (!plPinRefsDel(MAP_UI.locId, pinId, idx)) return;
  renderMapInspector();
  renderMapPinPopover();
};
app.mapJumpInv = function (invId) {
  if (!invId) return;
  if (typeof switchTab === "function") switchTab("chars");
  var el = $("inv_" + invId) || document.querySelector('[data-inv="' + invId + '"]');
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.style.boxShadow = "0 0 0 2px var(--gold2)";
    setTimeout(function () { el.style.boxShadow = ""; }, 1200);
  }
};
app.mapToggleOverlay = function (ovId) {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId);
  if (!loc || !loc.map || !Array.isArray(loc.map.overlays)) return;
  var ov = loc.map.overlays.filter(function (o) { return o && o.id === ovId; })[0];
  if (!ov) return;
  ov.revealed = !ov.revealed;
  // Auto-sync pins belonging to this secret area so clues/doors appear/hide together with the room
  (loc.map.pins || []).forEach(function (p) {
    if (p && p.secretGroup && p.secretGroup === ov.name) {
      p.hidden = !ov.revealed;
    }
  });
  save(); renderMapView(); publishNow();
  if (ov.revealed && rt.NET.online && ov.imgId) serveImgs([ov.imgId]);
  flashChip(ov.revealed ? ("✨ 已向玩家显现隐藏区域「" + (ov.name || "密室") + "」") : ("🔒 已重新隐藏区域「" + (ov.name || "密室") + "」"));
};
app.mapJumpToPin = function (locId, pinId) {
  if (!locId) return;
  var target = mapFindLoc(locId);
  if (!target || !target.map || !target.map.imgId) {
    flashChip("该地点暂无互动地图", true);
    return;
  }
  if (!isKpSide() && target.revealed === false) {
    flashChip("该地图尚未公开", true);
    return;
  }
  var switched = MAP_UI.locId !== locId;
  if (switched && MAP_UI.locId) {
    MAP_UI.parentStack = MAP_UI.parentStack || [];
    if (MAP_UI.parentStack[MAP_UI.parentStack.length - 1] !== MAP_UI.locId) {
      MAP_UI.parentStack.push(MAP_UI.locId);
    }
  }
  MAP_UI.locId = locId;
  MAP_UI.selectedPinId = pinId || null;
  MAP_UI.hoverPinId = null;
  renderMapView(switched);
  if (MAP_UI.board) MAP_UI.board.selectPin(pinId || null);
  var pin = (target.map.pins || []).filter(function (p) { return p && p.id === pinId; })[0];
  if (pin) {
    if (pin.zoneName && MAP_UI.board && typeof MAP_UI.board.flashZone === "function") {
      MAP_UI.board.flashZone(pin.zoneId || "", pin.zoneName);
    }
    var m = mapResolvePinMeta(pin);
    var nm = (m && m.text) || pin.label || "棋子";
    var pos = formatPinLocationText(pin);
    flashChip("🗺 已定位到「" + (target.name || "地图") + "」→ " + nm + (pos ? ("（📍 " + pos + "）") : ""));
  }
};
app.mapSetPinHidden = function (locId, pinId, hidden) {
  if (!isKpSide()) return;
  var loc = mapFindLoc(locId || MAP_UI.locId);
  if (!loc || !loc.map || !Array.isArray(loc.map.pins)) return;
  var pin = loc.map.pins.filter(function (p) { return p && p.id === pinId; })[0];
  if (!pin) return;
  pin.hidden = !!hidden;
  save(); renderMapView(); publishNow();
  var m = mapResolvePinMeta(pin);
  var nm = (m && m.text) || pin.label || "棋子";
  if (pin.hidden) {
    flashChip("↩ 已收回棋子「" + nm + "」（对玩家隐藏，KP 仍可在未公开栏与画布紫环查看）");
  } else if (m.hidden || loc.revealed === false) {
    flashChip("👁 已取消棋子「" + nm + "」的手动隐藏，但对应条目或地图本身尚未公开，玩家暂时仍不可见");
  } else {
    flashChip("👁 已公开棋子「" + nm + "」给玩家");
  }
};
app.mapPinToggleHide = function (pinId) {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId); if (!loc || !loc.map) return;
  var pin = (loc.map.pins || []).filter(function (p) { return p.id === pinId; })[0]; if (!pin) return;
  app.mapSetPinHidden(loc.id, pin.id, !pin.hidden);
};
app.mapPinToggleProp = function (pinId) {
  if (!isKpSide() || !window.COC_MAP) return;
  var loc = mapFindLoc(MAP_UI.locId); if (!loc || !loc.map) return;
  var pin = (loc.map.pins || []).filter(function (p) { return p.id === pinId; })[0]; if (!pin) return;
  if (window.COC_MAP.togglePropState(pin)) {
    save(); renderMapView(); publishNow();
    flashChip("已切换状态：" + pin.icon + " " + pin.label);
  }
};
app.mapPinDelete = function (pinId) {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId); if (!loc || !loc.map) return;
  loc.map.pins = (loc.map.pins || []).filter(function (p) { return p.id !== pinId; });
  if (MAP_UI.selectedPinId === pinId) MAP_UI.selectedPinId = null;
  if (MAP_UI.board) MAP_UI.board.selectPin(null);
  save(); renderMapView(); publishNow();
};
app.mapZoom = function (dir) {
  if (!MAP_UI.board) return;
  if (dir > 0) MAP_UI.board.zoomIn();
  else MAP_UI.board.zoomOut();
};
app.mapFit = function () {
  if (MAP_UI.board) MAP_UI.board.fit();
};

function syncPcTokensAdd(invIds, targetLocs) {
  if (!isKpSide() || !window.COC_MAP || typeof window.COC_MAP.ensurePcPinsInTray !== "function") return 0;
  var locs = Array.isArray(targetLocs) ? targetLocs : ((rt.state.scenario && rt.state.scenario.locations) || []);
  return window.COC_MAP.ensurePcPinsInTray(locs, invIds, {
    makeId: function () { return "p_" + uid(); }
  });
}

function syncPcTokensRemove(invIds) {
  if (!isKpSide() || !window.COC_MAP || typeof window.COC_MAP.removePcPins !== "function") return 0;
  var locs = (rt.state.scenario && rt.state.scenario.locations) || [];
  var removedIds = window.COC_MAP.removePcPins(locs, invIds);
  if (removedIds.length && MAP_UI.selectedPinId && removedIds.indexOf(MAP_UI.selectedPinId) >= 0) {
    MAP_UI.selectedPinId = null;
    if (MAP_UI.board) MAP_UI.board.selectPin(null);
  }
  return removedIds.length;
}

  rt.map = {
    MAP_UI: MAP_UI,
    renderMapView: renderMapView,
    bindMapBoard: bindMapBoard,
    handleMapPingEvent: handleMapPingEvent,
    handleMapDoodleEvent: handleMapDoodleEvent,
    handleMapDoodleClearEvent: handleMapDoodleClearEvent,
    handleMapPinMoveEvent: handleMapPinMoveEvent,
    handleMapPinLockEvent: handleMapPinLockEvent,
    handleMapPushEvent: handleMapPushEvent,
    syncPcTokensAdd: syncPcTokensAdd,
    syncPcTokensRemove: syncPcTokensRemove,
    onProjectedMapChanged: onProjectedMapChanged,
    mapFindLoc: mapFindLoc,
    mapVisibleLocations: mapVisibleLocations
  };
})(window.__COC_RT);
