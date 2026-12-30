/* ============================================================
   CoC Map & Scene Pinboard Engine (COC_MAP)
   - Dual-layer LAN projection: static base image + lightweight JSON overlay
   - Normalized 0..1 coordinates (desktop widescreen & mobile vertical aligned)
   - Strict redaction helper (hides hidden pins, unpublished NPCs/clues/locs & kpNote)
   - Interactive HTML5 Canvas with pan/zoom, drag pins, Fog of War (rect & brush),
     and live golden Spotlight Ping ripples
   ============================================================ */
(function (root) {
  "use strict";

  var COMBAT_FACTIONS = [
    { key: "ally",    name: "调查方", short: "蓝", color: "#3b82f6", bg: "rgba(59, 130, 246, 0.28)", border: "#60a5fa", text: "#dbeafe" },
    { key: "enemy",   name: "敌对方", short: "红", color: "#ef4444", bg: "rgba(239, 68, 68, 0.28)", border: "#f87171", text: "#fee2e2" },
    { key: "green",   name: "援军方", short: "绿", color: "#22c55e", bg: "rgba(34, 197, 94, 0.26)", border: "#4ade80", text: "#dcfce7" },
    { key: "neutral", name: "中立方", short: "黄", color: "#eab308", bg: "rgba(234, 179, 8, 0.25)", border: "#facc15", text: "#fef9c3" },
    { key: "purple",  name: "神秘方", short: "紫", color: "#a855f7", bg: "rgba(168, 85, 247, 0.28)", border: "#c084fc", text: "#f3e8ff" },
    { key: "cyan",    name: "第三方", short: "青", color: "#06b6d4", bg: "rgba(6, 182, 212, 0.26)", border: "#22d3ee", text: "#cffafe" }
  ];

  function getFactionInfo(key, fallbackSide) {
    var k = String(key || "").trim();
    if (!k) k = fallbackSide === "npc" ? "enemy" : "ally";
    for (var i = 0; i < COMBAT_FACTIONS.length; i++) {
      if (COMBAT_FACTIONS[i].key === k) return COMBAT_FACTIONS[i];
    }
    return COMBAT_FACTIONS[0];
  }

  var PROP_PRESETS = [
    { key: "door_locked", icon: "🔒", label: "上锁的门", status: "上锁", color: "#d67a5c", alt: { icon: "🚪", label: "已开的门", status: "已开", color: "#7cc97e" } },
    { key: "door_open", icon: "🚪", label: "已开的门", status: "已开", color: "#7cc97e", alt: { icon: "🔒", label: "上锁的门", status: "上锁", color: "#d67a5c" } },
    { key: "fire", icon: "🔥", label: "起火", status: "危险", color: "#e85d3f" },
    { key: "blood", icon: "🩸", label: "血迹", status: "异常", color: "#c94242" },
    { key: "warn", icon: "⚠️", label: "陷阱 / 危险", status: "注意", color: "#e5a93c" },
    { key: "light", icon: "🕯️", label: "灯光 / 照明", status: "亮着", color: "#ebd078", alt: { icon: "🌑", label: "灯光已熄", status: "熄灭", color: "#7c7a8a" } },
    { key: "item", icon: "📦", label: "关键物件", status: "", color: "#c8a24b" },
    { key: "tracks", icon: "👣", label: "足迹", status: "", color: "#8fb6d9" },
    { key: "sigil", icon: "🔮", label: "神秘法阵", status: "诡异", color: "#b182e8" },
    { key: "body", icon: "💀", label: "尸体", status: "", color: "#a59eb0" }
  ];

  function r4(n) {
    var v = Number(n);
    if (!isFinite(v)) return 0;
    return Math.round(v * 10000) / 10000;
  }

  function clamp01(n) {
    var v = Number(n);
    if (!isFinite(v)) return 0.5;
    if (v < 0) return 0;
    if (v > 1) return 1;
    return r4(v);
  }

  function clampPinCoord(n) {
    var v = Number(n);
    if (!isFinite(v)) return 0.5;
    if (v < -0.45) return -0.45;
    if (v > 1.45) return 1.45;
    return r4(v);
  }

  function canDragPin(pin, opts) {
    if (!pin || pin.locked) return false;
    opts = opts || {};
    if (opts.isKp) return true;
    if (opts.canAct && pin.kind === "pc") return true;
    return false;
  }

  function canToggleLockPin(pin, opts) {
    if (!pin) return false;
    opts = opts || {};
    if (opts.isKp) return true;
    if (opts.canAct && pin.kind === "pc") return true;
    return false;
  }

  function nextOffMapPos(pins) {
    var list = Array.isArray(pins) ? pins : [];
    var cols = [1.075, 1.155, 1.235];
    var rows = 7;
    for (var c = 0; c < cols.length; c++) {
      for (var r = 0; r < rows; r++) {
        var cx = cols[c];
        var cy = r4(0.11 + r * 0.13);
        var busy = list.some(function (p) {
          return p && Math.abs((+p.x || 0) - cx) < 0.055 && Math.abs((+p.y || 0) - cy) < 0.09;
        });
        if (!busy) return { x: cx, y: cy };
      }
    }
    var n = list.length;
    return { x: r4(1.075 + (n % 3) * 0.08), y: r4(0.11 + ((Math.floor(n / 3)) % 7) * 0.13) };
  }

  function ensurePcPinsInTray(locations, invIds, opts) {
    opts = opts || {};
    var locs = Array.isArray(locations) ? locations : [];
    var ids = Array.isArray(invIds) ? invIds.filter(Boolean) : [];
    if (!locs.length || !ids.length) return 0;
    var added = 0;
    for (var li = 0; li < locs.length; li++) {
      var loc = locs[li];
      if (!loc || !loc.map || !loc.map.imgId) continue;
      if (!Array.isArray(loc.map.pins)) loc.map.pins = [];
      for (var ii = 0; ii < ids.length; ii++) {
        var invId = String(ids[ii]);
        var exists = false;
        for (var pi = 0; pi < loc.map.pins.length; pi++) {
          var ep = loc.map.pins[pi];
          if (ep && ep.kind === "pc" && ep.refId === invId) { exists = true; break; }
        }
        if (exists) continue;
        var pos = nextOffMapPos(loc.map.pins);
        var pid = typeof opts.makeId === "function" ? String(opts.makeId(invId, loc)) : ("p_pc_" + invId);
        var suffix = 1;
        while (loc.map.pins.some(function (x) { return x && x.id === pid; })) {
          pid = "p_pc_" + invId + "_" + (suffix++);
        }
        loc.map.pins.push({
          id: pid,
          kind: "pc",
          refId: invId,
          x: pos.x,
          y: pos.y,
          label: "",
          icon: "",
          color: "",
          status: "",
          hidden: false,
          locked: false,
          kpNote: ""
        });
        added += 1;
      }
    }
    return added;
  }

  function removePcPins(locations, invIds) {
    var locs = Array.isArray(locations) ? locations : [];
    var ids = Array.isArray(invIds) ? invIds.filter(Boolean) : [];
    if (!locs.length || !ids.length) return [];
    var rm = {};
    for (var i = 0; i < ids.length; i++) rm[String(ids[i])] = true;
    var removedIds = [];
    for (var li = 0; li < locs.length; li++) {
      var loc = locs[li];
      if (!loc || !loc.map || !Array.isArray(loc.map.pins)) continue;
      var kept = [];
      for (var pi = 0; pi < loc.map.pins.length; pi++) {
        var p = loc.map.pins[pi];
        if (p && p.kind === "pc" && rm[String(p.refId || "")]) {
          if (p.id) removedIds.push(p.id);
        } else {
          kept.push(p);
        }
      }
      loc.map.pins = kept;
    }
    return removedIds;
  }

  function normalizeFogOp(op) {
    if (!op || typeof op !== "object") return null;
    var mode = op.mode === "hide" ? "hide" : "reveal";
    if (op.shape === "rect") {
      var x = clamp01(op.x), y = clamp01(op.y);
      var w = clamp01(op.w), h = clamp01(op.h);
      if (w <= 0.002 || h <= 0.002) return null;
      return { mode: mode, shape: "rect", x: x, y: y, w: w, h: h };
    }
    if (op.shape === "path" && Array.isArray(op.pts) && op.pts.length) {
      var pts = [];
      for (var i = 0; i < op.pts.length; i++) {
        var pt = op.pts[i];
        if (!Array.isArray(pt) || pt.length < 2) continue;
        pts.push([clamp01(pt[0]), clamp01(pt[1])]);
      }
      if (!pts.length) return null;
      var rad = Math.max(0.01, Math.min(0.35, r4(op.r || 0.055)));
      return { mode: mode, shape: "path", r: rad, pts: pts };
    }
    if (op.shape === "circle") {
      return { mode: mode, shape: "circle", x: clamp01(op.x), y: clamp01(op.y), r: Math.max(0.01, Math.min(0.5, r4(op.r || 0.08))) };
    }
    return null;
  }

  function normalizePinRefs(rawRefs) {
    if (!Array.isArray(rawRefs) || !rawRefs.length) return [];
    var out = [], seen = {};
    for (var i = 0; i < rawRefs.length && out.length < 12; i++) {
      var r = rawRefs[i];
      if (!r || typeof r !== "object") continue;
      var t = /^(c|l|n)$/.test(r.t) ? r.t : "";
      var id = r.id ? String(r.id).slice(0, 64) : "";
      if (!t || !id) continue;
      var k = t + ":" + id;
      if (seen[k]) continue;
      seen[k] = 1;
      out.push({ t: t, id: id, pub: r.pub !== false });
    }
    return out;
  }

  function normalizePin(p) {
    if (!p || typeof p !== "object" || !p.id) return null;
    var kind = /^(pc|npc|kp|loc|clue|prop)$/.test(p.kind) ? p.kind : "prop";
    var out = {
      id: String(p.id),
      kind: kind,
      refId: p.refId ? String(p.refId) : "",
      x: clampPinCoord(p.x),
      y: clampPinCoord(p.y),
      label: String(p.label || "").slice(0, 60),
      icon: String(p.icon || "").slice(0, 8),
      color: String(p.color || "").slice(0, 24),
      status: String(p.status || "").slice(0, 24),
      hidden: !!p.hidden,
      locked: !!p.locked,
      kpNote: String(p.kpNote || "").slice(0, 300),
      refs: normalizePinRefs(p.refs)
    };
    if (p.secretGroup) out.secretGroup = String(p.secretGroup).slice(0, 60);
    if (p.zoneId) out.zoneId = String(p.zoneId).slice(0, 64);
    if (p.zoneName) out.zoneName = String(p.zoneName).slice(0, 80);
    return out;
  }

  function normalizeSnapZone(z) {
    if (!z || typeof z !== "object" || !z.name) return null;
    var name = String(z.name || "").trim().slice(0, 60);
    if (!name) return null;
    var x = clamp01(z.x), y = clamp01(z.y);
    var w = Math.max(0.008, Math.min(1, r4(Number(z.w) || 0.05)));
    var h = Math.max(0.008, Math.min(1, r4(Number(z.h) || 0.05)));
    var out = {
      id: String(z.id || ("sz_" + name)).slice(0, 64),
      name: name,
      kind: /^(room|landmark|zone|object)$/.test(z.kind) ? z.kind : "room",
      shape: z.shape === "ellipse" ? "ellipse" : "rect",
      x: x,
      y: y,
      w: w,
      h: h,
      cx: clamp01(z.cx !== undefined ? z.cx : (x + w / 2)),
      cy: clamp01(z.cy !== undefined ? z.cy : (y + h / 2))
    };
    if (z.secretGroup) out.secretGroup = String(z.secretGroup).trim().slice(0, 60);
    return out;
  }

  function normalizeOverlay(o) {
    if (!o || typeof o !== "object" || !o.id || !o.imgId) return null;
    var x = clamp01(o.x), y = clamp01(o.y);
    var w = clamp01(o.w), h = clamp01(o.h);
    if (w <= 0.002 || h <= 0.002) return null;
    return {
      id: String(o.id).slice(0, 64),
      name: String(o.name || "隐藏区域").slice(0, 60),
      imgId: String(o.imgId),
      x: x,
      y: y,
      w: w,
      h: h,
      revealed: !!o.revealed
    };
  }

  function normalizeMap(raw) {
    if (!raw || typeof raw !== "object" || !raw.imgId) return null;
    var fogRaw = (raw.fog && typeof raw.fog === "object") ? raw.fog : {};
    var ops = Array.isArray(fogRaw.ops) ? fogRaw.ops.map(normalizeFogOp).filter(Boolean) : [];
    var pins = Array.isArray(raw.pins) ? raw.pins.map(normalizePin).filter(Boolean) : [];
    var overlays = Array.isArray(raw.overlays) ? raw.overlays.map(normalizeOverlay).filter(Boolean) : [];
    var snapZones = Array.isArray(raw.snapZones) ? raw.snapZones.map(normalizeSnapZone).filter(Boolean) : [];
    return {
      imgId: String(raw.imgId),
      w: Math.max(1, Math.round(+raw.w || 1600)),
      h: Math.max(1, Math.round(+raw.h || 1000)),
      name: String(raw.name || "地图").slice(0, 100),
      fog: { enabled: !!fogRaw.enabled, ops: ops },
      pins: pins,
      overlays: overlays,
      snapZones: snapZones
    };
  }

  /* Strict KP -> PL/OB redaction:
     - Drops hidden pins
     - Drops pins bound to unpublished NPCs, clues, or locations
     - Strips kpNote from all pins and strips unrevealed secret snapZones / zoneNames
     - Enriches PC/NPC pins with live public names and PC dead state */
  function redactMap(raw, ctx) {
    var m = normalizeMap(raw);
    if (!m) return null;
    ctx = ctx || {};
    var pubLocMap = ctx.pubLocMap || {};
    var pubClueMap = ctx.pubClueMap || {};
    var pubNpcMap = ctx.pubNpcMap || {};
    var invMap = ctx.invMap || {};

    var outOverlays = (m.overlays || []).filter(function (o) { return o && o.revealed; }).map(function (o) {
      return { id: o.id, name: o.name, imgId: o.imgId, x: o.x, y: o.y, w: o.w, h: o.h, revealed: true };
    });
    var revealedSecMap = {};
    for (var ri = 0; ri < outOverlays.length; ri++) {
      if (outOverlays[ri].name) revealedSecMap[String(outOverlays[ri].name).trim()] = 1;
    }
    var hiddenZoneIds = {};
    var outSnapZones = [];
    for (var zi = 0; zi < (m.snapZones || []).length; zi++) {
      var sz = m.snapZones[zi];
      var sg = String(sz.secretGroup || "").trim();
      if (sg && !revealedSecMap[sg]) {
        hiddenZoneIds[sz.id] = 1;
        continue;
      }
      outSnapZones.push({
        id: sz.id, name: sz.name, kind: sz.kind, shape: sz.shape,
        x: sz.x, y: sz.y, w: sz.w, h: sz.h, cx: sz.cx, cy: sz.cy
      });
    }

    var outPins = [];
    for (var i = 0; i < m.pins.length; i++) {
      var p = m.pins[i];
      if (p.hidden) continue;
      var dto = {
        id: p.id,
        kind: p.kind,
        refId: p.refId,
        x: p.x,
        y: p.y,
        label: p.label,
        icon: p.icon,
        color: p.color,
        status: p.status,
        locked: !!p.locked
      };
      if (p.zoneId && !hiddenZoneIds[p.zoneId]) {
        dto.zoneId = p.zoneId;
        if (p.zoneName) dto.zoneName = p.zoneName;
      } else if (!p.zoneId && p.zoneName) {
        dto.zoneName = p.zoneName;
      }
      if (p.kind === "npc") {
        var npcInfo = p.refId ? pubNpcMap[p.refId] : null;
        if (!npcInfo) continue;
        dto.liveName = npcInfo.name || dto.label || "NPC";
        if (npcInfo.avatar) dto.avatar = String(npcInfo.avatar);
      } else if (p.kind === "clue") {
        var clueInfo = p.refId ? pubClueMap[p.refId] : null;
        if (!clueInfo) continue;
        dto.liveName = clueInfo.title || dto.label || "线索";
      } else if (p.kind === "loc") {
        var locInfo = p.refId ? pubLocMap[p.refId] : null;
        if (!locInfo) continue;
        dto.liveName = locInfo.name || dto.label || "地点";
        dto.hasMap = !!locInfo.hasMap;
      } else if (p.kind === "pc") {
        var invInfo = p.refId ? invMap[p.refId] : null;
        if (invInfo) {
          dto.liveName = invInfo.name || dto.label || "调查员";
          dto.dead = !!invInfo.dead;
          if (invInfo.avatar) dto.avatar = String(invInfo.avatar);
        }
      } else if (p.kind === "kp") {
        dto.liveName = ctx.kpName || dto.label || "KP";
        if (ctx.kpAvatar) dto.avatar = String(ctx.kpAvatar);
      }
      if (Array.isArray(p.refs) && p.refs.length) {
        dto.refs = p.refs.filter(function (r) {
          if (!r || !r.id || r.pub === false) return false;
          if (r.t === "c") return !!pubClueMap[r.id];
          if (r.t === "l") return !!pubLocMap[r.id];
          if (r.t === "n") return !!pubNpcMap[r.id];
          return false;
        });
      }
      outPins.push(dto);
    }

    return {
      imgId: m.imgId,
      w: m.w,
      h: m.h,
      name: m.name,
      fog: {
        enabled: !!m.fog.enabled,
        ops: m.fog.enabled ? m.fog.ops.slice() : []
      },
      pins: outPins,
      overlays: outOverlays,
      snapZones: outSnapZones
    };
  }

  function mapSig(raw) {
    if (!raw || !raw.imgId) return "-";
    var f = raw.fog || {};
    var ops = Array.isArray(f.ops) ? f.ops : [];
    var pins = Array.isArray(raw.pins) ? raw.pins : [];
    var overlays = Array.isArray(raw.overlays) ? raw.overlays : [];
    var snapZones = Array.isArray(raw.snapZones) ? raw.snapZones : [];
    var ps = pins.map(function (p) {
      var rs = Array.isArray(p.refs) ? p.refs.map(function (r) { return r.t + r.id + (r.pub === false ? ":0" : ":1"); }).join(",") : "";
      return [p.id, p.kind, p.refId || "", p.x, p.y, p.label || "", p.liveName || "", p.avatar || "", p.icon || "", p.status || "", p.color || "", p.hidden ? 1 : 0, p.locked ? 1 : 0, p.dead ? 1 : 0, p.zoneId || "", p.zoneName || "", rs].join(".");
    }).join(";");
    var os = overlays.map(function (o) {
      return [o.id, o.imgId, o.revealed ? 1 : 0, o.x, o.y, o.w, o.h].join(".");
    }).join(";");
    var fs = (f.enabled ? "1:" : "0:") + ops.length + ":" + (ops.length ? JSON.stringify(ops[ops.length - 1]).length : 0);
    return raw.imgId + "|" + fs + "|" + ps + "|" + os + "|z" + snapZones.length;
  }

  /* ============================================================
     Smart Zone Auto-Snap & Zero-Overlap Token Placement
     - Snaps tokens onto rooms / landmarks / labeled items (both from COC-MAP snapZones and manual loc/prop pins)
     - Guarantees two tokens NEVER stack/overlap on top of each other
     - Records resolved zoneId & zoneName on the token for instant location readout
     ============================================================ */
  function pointInSnapZone(x, y, z, pad) {
    pad = pad || 0;
    if (z.shape === "ellipse") {
      var rx = Math.max(0.004, z.w / 2 + pad);
      var ry = Math.max(0.004, z.h / 2 + pad);
      var nx = (x - z.cx) / rx;
      var ny = (y - z.cy) / ry;
      return (nx * nx + ny * ny) <= 1;
    }
    return x >= (z.x - pad) && x <= (z.x + z.w + pad) && y >= (z.y - pad) && y <= (z.y + z.h + pad);
  }

  function clampInsideSnapZone(x, y, z) {
    var padX = Math.min(z.w * 0.16, 0.014);
    var padY = Math.min(z.h * 0.16, 0.016);
    if (z.shape === "ellipse") {
      var rx = Math.max(0.004, z.w / 2 - padX);
      var ry = Math.max(0.004, z.h / 2 - padY);
      var dx = (x - z.cx) / rx;
      var dy = (y - z.cy) / ry;
      var len = Math.hypot(dx, dy);
      if (len > 1) {
        return { x: z.cx + (dx / len) * rx, y: z.cy + (dy / len) * ry };
      }
      return { x: x, y: y };
    }
    var minX = z.x + padX, maxX = z.x + z.w - padX;
    var minY = z.y + padY, maxY = z.y + z.h - padY;
    return {
      x: minX <= maxX ? Math.max(minX, Math.min(maxX, x)) : z.cx,
      y: minY <= maxY ? Math.max(minY, Math.min(maxY, y)) : z.cy
    };
  }

  function collectVisibleSnapZones(map, pin, isKp) {
    var zones = [];
    var revealedSec = {};
    var overlays = Array.isArray(map && map.overlays) ? map.overlays : [];
    for (var oi = 0; oi < overlays.length; oi++) {
      if (overlays[oi] && overlays[oi].revealed && overlays[oi].name) {
        revealedSec[String(overlays[oi].name).trim()] = 1;
      }
    }
    var seenNames = {};
    var explicit = Array.isArray(map && map.snapZones) ? map.snapZones : [];
    for (var i = 0; i < explicit.length; i++) {
      var z = normalizeSnapZone(explicit[i]);
      if (!z) continue;
      if (!isKp && z.secretGroup && !revealedSec[z.secretGroup]) continue;
      zones.push(z);
      seenNames[z.name] = 1;
    }
    // Fallback synthetic snap zones from existing loc/prop pins (works even on non-COC-MAP uploaded maps!)
    var pins = Array.isArray(map && map.pins) ? map.pins : [];
    for (var pi = 0; pi < pins.length; pi++) {
      var op = pins[pi];
      if (!op || (pin && op.id === pin.id)) continue;
      if (op.x < 0 || op.x > 1 || op.y < 0 || op.y > 1) continue;
      if (op.kind !== "loc" && op.kind !== "prop") continue;
      if (!isKp && op.hidden) continue;
      var pname = String(op.liveName || op.label || "").trim();
      if (!pname || seenNames[pname]) continue;
      var zw = op.kind === "loc" ? 0.088 : 0.068;
      var zh = op.kind === "loc" ? 0.098 : 0.076;
      zones.push({
        id: "pinz_" + op.id,
        name: pname,
        kind: op.kind === "loc" ? "landmark" : "object",
        shape: "ellipse",
        x: clamp01(op.x - zw / 2),
        y: clamp01(op.y - zh / 2),
        w: zw,
        h: zh,
        cx: clamp01(op.x),
        cy: clamp01(op.y),
        fromPin: true
      });
    }
    return zones;
  }

  function resolveTokenSnap(map, pin, rawX, rawY, opts) {
    opts = opts || {};
    var isKp = !!opts.isKp;
    var x = clampPinCoord(rawX);
    var y = clampPinCoord(rawY);
    if (!map || !pin) {
      return { x: r4(x), y: r4(y), snapped: false, zone: null, zoneId: "", zoneName: "", nudged: false };
    }

    var mw = Math.max(700, +map.w || 1600);
    var mh = Math.max(500, +map.h || 1000);
    // Normalized minimum center-to-center separation (~44px equivalent so circular tokens never overlap)
    var sepX = Math.max(0.032, Math.min(0.062, 44 / mw));
    var sepY = Math.max(0.042, Math.min(0.082, 44 / mh));

    // Other pins to avoid overlapping (all movable character tokens + same-layer markers)
    var others = [];
    var allPins = Array.isArray(map.pins) ? map.pins : [];
    for (var i = 0; i < allPins.length; i++) {
      var o = allPins[i];
      if (!o || o.id === pin.id) continue;
      if (!isKp && o.hidden) continue;
      // Avoid overlapping other character tokens, and avoid stacking dead-center on non-loc pins
      if (o.kind === "pc" || o.kind === "npc" || o.kind === "kp" || o.kind === pin.kind) {
        others.push(o);
      }
    }

    function isFree(cx, cy, strictSep) {
      var sx = sepX * (strictSep || 1);
      var sy = sepY * (strictSep || 1);
      for (var k = 0; k < others.length; k++) {
        var dx = (cx - others[k].x) / sx;
        var dy = (cy - others[k].y) / sy;
        if (dx * dx + dy * dy < 0.96) return false;
      }
      return true;
    }

    // Dropped in off-map staging tray -> clear map zone, keep anti-overlap inside tray
    if (x > 1.005 || x < -0.005 || y < -0.005 || y > 1.005) {
      var tx = x, ty = y, nudgedTray = false;
      if (!isFree(tx, ty, 0.92)) {
        for (var tr = 1; tr <= 6; tr++) {
          var foundT = false;
          for (var ta = 0; ta < 12; ta++) {
            var tang = (ta / 12) * Math.PI * 2;
            var candTx = clampPinCoord(tx + Math.cos(tang) * sepX * tr * 0.95);
            var candTy = clampPinCoord(ty + Math.sin(tang) * sepY * tr * 0.95);
            if (isFree(candTx, candTy, 0.92)) {
              tx = candTx; ty = candTy; nudgedTray = true; foundT = true; break;
            }
          }
          if (foundT) break;
        }
      }
      return { x: r4(tx), y: r4(ty), snapped: false, zone: null, zoneId: "", zoneName: "", nudged: nudgedTray };
    }

    // Location pins themselves are placed freely (don't snap to other locations)
    if (pin.kind === "loc") {
      return { x: r4(x), y: r4(y), snapped: false, zone: null, zoneId: "", zoneName: "", nudged: false };
    }

    // Alt-drag bypasses zone snapping for free manual placement while still preventing token overlap
    if (opts.skipSnap) {
      var sx = x, sy = y, nudgedSkip = false;
      if (!isFree(sx, sy, 1)) {
        for (var sr = 1; sr <= 6; sr++) {
          var foundS = false;
          for (var sa = 0; sa < 12; sa++) {
            var sang = (sa / 12) * Math.PI * 2;
            var csx = Math.max(0.02, Math.min(0.98, sx + Math.cos(sang) * sepX * sr));
            var csy = Math.max(0.02, Math.min(0.98, sy + Math.sin(sang) * sepY * sr));
            if (isFree(csx, csy, 1)) {
              sx = csx; sy = csy; nudgedSkip = true; foundS = true; break;
            }
          }
          if (foundS) break;
        }
      }
      return { x: r4(sx), y: r4(sy), snapped: false, zone: null, zoneId: "", zoneName: "", nudged: nudgedSkip };
    }

    var zones = collectVisibleSnapZones(map, pin, isKp);
    var interiorHits = [];
    var marginHits = [];
    var magPad = 0.022;

    for (var zi = 0; zi < zones.length; zi++) {
      var z = zones[zi];
      if (pointInSnapZone(x, y, z, 0)) {
        interiorHits.push(z);
      } else if (pointInSnapZone(x, y, z, magPad)) {
        marginHits.push(z);
      }
    }

    var areaOf = function (z) { return Math.max(0.0001, z.w * z.h); };
    interiorHits.sort(function (a, b) { return areaOf(a) - areaOf(b); });
    marginHits.sort(function (a, b) {
      var da = Math.hypot(x - a.cx, y - a.cy);
      var db = Math.hypot(x - b.cx, y - b.cy);
      return da - db;
    });

    var matched = interiorHits[0] || marginHits[0] || null;
    if (!matched) {
      // Free placement on open ground — still prevent stacking on top of another token
      var fx = x, fy = y, nudgedFree = false;
      if (!isFree(fx, fy, 1)) {
        for (var fr = 1; fr <= 6; fr++) {
          var foundF = false;
          for (var fa = 0; fa < 12; fa++) {
            var fang = (fa / 12) * Math.PI * 2;
            var cfx = Math.max(0.02, Math.min(0.98, fx + Math.cos(fang) * sepX * fr));
            var cfy = Math.max(0.02, Math.min(0.98, fy + Math.sin(fang) * sepY * fr));
            if (isFree(cfx, cfy, 1)) {
              fx = cfx; fy = cfy; nudgedFree = true; foundF = true; break;
            }
          }
          if (foundF) break;
        }
      }
      return { x: r4(fx), y: r4(fy), snapped: false, zone: null, zoneId: "", zoneName: "", nudged: nudgedFree };
    }

    // Compose rich display name: e.g. "主人书房 · 红木书桌" if an object sits inside a room
    var displayName = matched.name;
    if (matched.kind === "object") {
      for (var ri = 0; ri < interiorHits.length; ri++) {
        var parentRoom = interiorHits[ri];
        if (parentRoom.id !== matched.id && parentRoom.kind === "room" && parentRoom.name !== matched.name) {
          displayName = parentRoom.name + " · " + matched.name;
          break;
        }
      }
    }

    // Snap inside zone bounds cleanly
    var clamped = clampInsideSnapZone(x, y, matched);
    var bestX = clamped.x, bestY = clamped.y;
    var nudged = Math.hypot(bestX - x, bestY - y) > 0.002;

    if (!isFree(bestX, bestY, 1)) {
      var placed = false;
      // Pass 1: search non-overlapping slots strictly INSIDE the zone (around drop point, then zone center)
      var anchors = [{ x: bestX, y: bestY }, { x: matched.cx, y: matched.cy }];
      for (var ai = 0; ai < anchors.length && !placed; ai++) {
        var anc = anchors[ai];
        for (var ring = 0.7; ring <= 4.2 && !placed; ring += 0.65) {
          var steps = Math.max(8, Math.round(ring * 10));
          for (var si = 0; si < steps; si++) {
            var ang = (si / steps) * Math.PI * 2 + ai * 0.4;
            var cx = anc.x + Math.cos(ang) * sepX * ring;
            var cy = anc.y + Math.sin(ang) * sepY * ring;
            if (!pointInSnapZone(cx, cy, matched, -0.003)) continue;
            if (isFree(cx, cy, 1)) {
              bestX = cx; bestY = cy; nudged = true; placed = true; break;
            }
          }
        }
      }
      // Pass 2: if a small building/object is crowded with multiple tokens, fan them cleanly around its immediate perimeter
      if (!placed) {
        for (var hr = 1.05; hr <= 3.6 && !placed; hr += 0.55) {
          var hSteps = 16;
          for (var hi = 0; hi < hSteps; hi++) {
            var hang = (hi / hSteps) * Math.PI * 2 - Math.PI / 2;
            var hcx = Math.max(0.02, Math.min(0.98, matched.cx + Math.cos(hang) * sepX * hr));
            var hcy = Math.max(0.02, Math.min(0.98, matched.cy + Math.sin(hang) * sepY * hr));
            if (isFree(hcx, hcy, 1)) {
              bestX = hcx; bestY = hcy; nudged = true; placed = true; break;
            }
          }
        }
      }
    }

    return {
      x: r4(bestX),
      y: r4(bestY),
      snapped: true,
      zone: matched,
      zoneId: matched.id,
      zoneName: displayName,
      nudged: nudged
    };
  }

  /** Finds a visible snap zone and all character tokens (PC/NPC/KP) currently located inside that room/landmark */
  function isOffMapPos(x, y) {
    return x > 1.005 || x < -0.005 || y < -0.005 || y > 1.005;
  }

  /* ============================================================
     Reconcile Non-PC Tokens on Current Map:
     - PC tokens (`kind === "pc"`) are STRICTLY excluded (always manual drag & snap)
     - Non-PC tokens belonging to THIS map (matching curLoc / child room / snapZone) auto-snap onto the map
     - Non-PC tokens belonging to ANOTHER map (or carrying a stale zoneId from another map) auto-return to off-map staging tray
     ============================================================ */
  function reconcileMapTokens(curLoc, scenario, opts) {
    opts = opts || {};
    var isKp = opts.isKp !== false;
    if (!curLoc || !curLoc.map || !curLoc.map.imgId || !Array.isArray(curLoc.map.pins)) {
      return { changed: false, snapped: [], returned: [] };
    }
    var map = curLoc.map;
    var sc = scenario || {};
    var allLocs = Array.isArray(sc.locations) ? sc.locations : [];
    var allNpcs = Array.isArray(sc.npcs) ? sc.npcs : [];
    var allClues = Array.isArray(sc.clues) ? sc.clues : [];

    var locById = {};
    var childLocIds = {};
    for (var li = 0; li < allLocs.length; li++) {
      var l = allLocs[li];
      if (!l || !l.id) continue;
      locById[l.id] = l;
      if (l.parent === curLoc.id) childLocIds[l.id] = l;
    }
    var npcById = {};
    for (var ni = 0; ni < allNpcs.length; ni++) {
      if (allNpcs[ni] && allNpcs[ni].id) npcById[allNpcs[ni].id] = allNpcs[ni];
    }
    var clueById = {};
    for (var ci = 0; ci < allClues.length; ci++) {
      if (allClues[ci] && allClues[ci].id) clueById[allClues[ci].id] = allClues[ci];
    }

    var zones = collectVisibleSnapZones(map, null, isKp);
    var zoneById = {};
    var zoneByName = {};
    for (var zi = 0; zi < zones.length; zi++) {
      var z = zones[zi];
      if (!z) continue;
      zoneById[z.id] = z;
      var zn = String(z.name || "").trim();
      if (zn && !zoneByName[zn]) zoneByName[zn] = z;
    }

    // Build reverse map: clueId -> array of locIds referencing this clue
    var clueLocIds = {};
    for (var rli = 0; rli < allLocs.length; rli++) {
      var rl = allLocs[rli];
      if (!rl || !Array.isArray(rl.refs)) continue;
      for (var rri = 0; rri < rl.refs.length; rri++) {
        var rf = rl.refs[rri];
        if (rf && rf.t === "c" && rf.id) {
          clueLocIds[rf.id] = clueLocIds[rf.id] || [];
          if (clueLocIds[rf.id].indexOf(rl.id) < 0) clueLocIds[rf.id].push(rl.id);
        }
      }
    }

    function matchZoneForLocIds(locIds) {
      var onThisMap = false;
      var bestZone = null;
      for (var k = 0; k < locIds.length; k++) {
        var lid = locIds[k];
        if (!lid) continue;
        var lo = locById[lid];
        var lname = lo ? String(lo.name || "").trim() : "";
        if (lid === curLoc.id) {
          onThisMap = true;
          if (!bestZone && lname && zoneByName[lname]) bestZone = zoneByName[lname];
        } else if (childLocIds[lid]) {
          onThisMap = true;
          if (lname && zoneByName[lname]) bestZone = zoneByName[lname];
        } else if (lname && zoneByName[lname]) {
          onThisMap = true;
          bestZone = zoneByName[lname];
        }
      }
      return { onThisMap: onThisMap, zone: bestZone };
    }

    var changed = false;
    var snapped = [];
    var returned = [];

    for (var pi = 0; pi < map.pins.length; pi++) {
      var p = map.pins[pi];
      if (!p) continue;
      // Player investigator tokens (pc) ALWAYS require manual drag & snap
      if (p.kind === "pc") continue;

      var status = "neutral"; // "on_map" | "off_map" | "neutral"
      var targetZone = null;

      if (p.kind === "npc" && p.refId) {
        var npc = npcById[p.refId];
        if (npc) {
          var appLocs = (npc.appear || []).map(function (a) { return a && a.loc; }).filter(Boolean);
          if (appLocs.length) {
            var nm = matchZoneForLocIds(appLocs);
            if (nm.onThisMap) { status = "on_map"; targetZone = nm.zone; }
            else { status = "off_map"; }
          }
        }
      } else if (p.kind === "loc" && p.refId) {
        var tl = locById[p.refId];
        if (tl) {
          var tname = String(tl.name || "").trim();
          if (tl.parent === curLoc.id || (tname && zoneByName[tname])) {
            status = "on_map";
            targetZone = (tname && zoneByName[tname]) || null;
          } else if (tl.id !== curLoc.id) {
            status = "off_map";
          }
        }
      } else if (p.kind === "clue" && p.refId) {
        var cl = clueById[p.refId];
        if (cl) {
          var cLocs = (clueLocIds[cl.id] || []).slice();
          (cl.refs || []).forEach(function (r) {
            if (r && r.t === "l" && r.id && cLocs.indexOf(r.id) < 0) cLocs.push(r.id);
          });
          var cname = String(cl.title || "").trim();
          if (cLocs.length) {
            var cm = matchZoneForLocIds(cLocs);
            if (cm.onThisMap) { status = "on_map"; targetZone = cm.zone || (cname && zoneByName[cname]) || null; }
            else { status = "off_map"; }
          } else if (cname && zoneByName[cname]) {
            status = "on_map";
            targetZone = zoneByName[cname];
          }
        }
      } else if (p.kind === "prop" || p.kind === "kp") {
        var plbl = String(p.label || "").trim();
        if (p.zoneId && !zoneById[p.zoneId]) {
          status = "off_map";
        } else if (plbl && zoneByName[plbl]) {
          status = "on_map";
          targetZone = zoneByName[plbl];
        }
      }

      var offNow = isOffMapPos(p.x, p.y);
      if (status === "off_map") {
        if (!offNow || p.zoneId || p.zoneName) {
          var trayPos = nextOffMapPos(map.pins.filter(function (x) { return x && x.id !== p.id; }));
          p.x = trayPos.x;
          p.y = trayPos.y;
          delete p.zoneId;
          delete p.zoneName;
          changed = true;
          returned.push(p.id);
        }
      } else if (status === "on_map") {
        if (!offNow) continue;
        var gx = targetZone ? targetZone.cx : (zones[0] ? zones[0].cx : 0.5);
        var gy = targetZone ? targetZone.cy : (zones[0] ? zones[0].cy : 0.5);
        var snapRes = resolveTokenSnap(map, p, gx, gy, { isKp: isKp });
        p.x = snapRes.x;
        p.y = snapRes.y;
        if (snapRes.zoneId) p.zoneId = snapRes.zoneId;
        else if (targetZone) p.zoneId = targetZone.id;
        else delete p.zoneId;
        if (snapRes.zoneName) p.zoneName = snapRes.zoneName;
        else if (targetZone) p.zoneName = targetZone.name;
        else if (curLoc.name) p.zoneName = curLoc.name;
        changed = true;
        snapped.push(p.id);
      }
    }

    return { changed: changed, snapped: snapped, returned: returned };
  }

  /* ============================================================
     Cross-Map Token Location Directory (Public vs Non-Public split)
     - KP sees ALL tokens across ALL maps split into `publicItems` and `privateItems`
     - PL / OB strictly see ONLY `publicItems` on revealed/accessible maps
     ============================================================ */
  function collectAllTokensDirectory(locations, opts) {
    opts = opts || {};
    var isKp = !!opts.isKp;
    var resolveMeta = typeof opts.resolvePinMeta === "function" ? opts.resolvePinMeta : null;
    var locs = Array.isArray(locations) ? locations : [];
    var publicItems = [];
    var privateItems = [];

    for (var li = 0; li < locs.length; li++) {
      var loc = locs[li];
      if (!loc || !loc.map || !loc.map.imgId || !Array.isArray(loc.map.pins)) continue;
      if (!isKp && loc.revealed === false) continue;
      var locHidden = isKp && loc.revealed === false;
      var pins = loc.map.pins;
      for (var pi = 0; pi < pins.length; pi++) {
        var p = pins[pi];
        if (!p || !p.id) continue;
        var meta = resolveMeta ? (resolveMeta(p, loc) || {}) : {};
        var isPinHidden = !!(p.hidden || meta.hidden || locHidden);
        if (!isKp && isPinHidden) continue;
        var offMap = isOffMapPos(p.x, p.y);
        var posLabel = offMap ? "♟ 备选区" : (p.zoneName ? ("📍 " + p.zoneName) : "📍 自由位置");
        var entry = {
          locId: loc.id,
          locName: loc.name || "未命名地图",
          locRevealed: loc.revealed !== false,
          pinId: p.id,
          kind: p.kind || "prop",
          refId: p.refId || "",
          name: meta.text || p.liveName || p.label || (p.kind === "pc" ? "调查员" : p.kind === "npc" ? "NPC" : p.kind === "kp" ? "KP" : "标记"),
          icon: p.icon || (p.kind === "pc" ? "🕵️" : p.kind === "npc" ? "👤" : p.kind === "kp" ? "★" : p.kind === "loc" ? "📍" : p.kind === "clue" ? "🔎" : "📌"),
          avatar: meta.avatar || p.avatar || "",
          dead: !!(meta.dead || p.dead),
          locked: !!p.locked,
          pinHidden: !!p.hidden,
          entityHidden: !!meta.hidden && !p.hidden,
          locHidden: locHidden,
          isPublic: !isPinHidden,
          offMap: offMap,
          zoneId: p.zoneId || "",
          zoneName: p.zoneName || "",
          posLabel: posLabel
        };
        if (entry.isPublic) publicItems.push(entry);
        else privateItems.push(entry);
      }
    }

    var kindRank = { pc: 1, npc: 2, kp: 3, loc: 4, clue: 5, prop: 6 };
    var sortFn = function (a, b) {
      var ra = kindRank[a.kind] || 9, rb = kindRank[b.kind] || 9;
      if (ra !== rb) return ra - rb;
      if (a.offMap !== b.offMap) return a.offMap ? 1 : -1;
      return String(a.name || "").localeCompare(String(b.name || ""), "zh-Hans-CN");
    };
    publicItems.sort(sortFn);
    privateItems.sort(sortFn);

    return {
      publicItems: publicItems,
      privateItems: isKp ? privateItems : []
    };
  }

  /* ============================================================
     Group Visible Tokens by Room / Location (for "按同房间分组" + 1-click room broadcast)
     ============================================================ */
  function groupTokensByLocation(locations, opts) {
    opts = opts || {};
    var curLocId = opts.curLocId || "";
    var dir = collectAllTokensDirectory(locations, opts);
    var all = opts.isKp ? dir.publicItems.concat(dir.privateItems) : dir.publicItems;
    var map = {};
    var order = [];

    for (var i = 0; i < all.length; i++) {
      var it = all[i];
      var subKey = it.offMap ? "__tray__" : (it.zoneName ? ("z:" + it.zoneName) : "__free__");
      var gKey = it.locId + "::" + subKey;
      if (!map[gKey]) {
        var subLabel = it.offMap ? "♟ 备选区" : (it.zoneName ? ("📍 " + it.zoneName) : "📍 地图自由区");
        map[gKey] = {
          key: gKey,
          locId: it.locId,
          locName: it.locName,
          zoneId: it.offMap ? "" : (it.zoneId || ""),
          zoneName: it.offMap ? "" : (it.zoneName || ""),
          offMap: !!it.offMap,
          subLabel: subLabel,
          groupLabel: it.locName + " · " + subLabel,
          items: [],
          pcIds: []
        };
        order.push(map[gKey]);
      }
      var g = map[gKey];
      g.items.push(it);
      if (it.kind === "pc" && it.refId && g.pcIds.indexOf(it.refId) < 0) {
        g.pcIds.push(it.refId);
      }
    }

    order.sort(function (a, b) {
      var ac = a.locId === curLocId ? 0 : 1;
      var bc = b.locId === curLocId ? 0 : 1;
      if (ac !== bc) return ac - bc;
      if (a.offMap !== b.offMap) return a.offMap ? 1 : -1;
      if ((b.pcIds.length > 0) !== (a.pcIds.length > 0)) return b.pcIds.length > 0 ? 1 : -1;
      return String(a.groupLabel).localeCompare(String(b.groupLabel), "zh-Hans-CN");
    });
    return order;
  }

  function findCoLocatedPins(map, zoneId, zoneName, opts) {
    opts = opts || {};
    var isKp = !!opts.isKp;
    var cleanId = String(zoneId || "").trim();
    var cleanName = String(zoneName || "").trim();
    var roomPrefix = cleanName.indexOf(" · ") > 0 ? cleanName.split(" · ")[0].trim() : cleanName;
    var zones = collectVisibleSnapZones(map, null, isKp);
    var targetZone = null;

    // Prefer the containing room zone when zoneName is "Room · Object" so roll-call covers the whole room
    if (roomPrefix && roomPrefix !== cleanName) {
      for (var r = 0; r < zones.length; r++) {
        if (zones[r].kind === "room" && zones[r].name === roomPrefix) { targetZone = zones[r]; break; }
      }
    }
    if (!targetZone && cleanId) {
      for (var i = 0; i < zones.length; i++) {
        if (zones[i].id === cleanId) { targetZone = zones[i]; break; }
      }
    }
    if (!targetZone && cleanName) {
      for (var j = 0; j < zones.length; j++) {
        if (zones[j].name === cleanName || zones[j].name === roomPrefix) { targetZone = zones[j]; break; }
      }
    }

    var label = (targetZone && targetZone.name) || roomPrefix || cleanName || "该区域";
    var matchedPins = [];
    var pins = Array.isArray(map && map.pins) ? map.pins : [];
    for (var pIdx = 0; pIdx < pins.length; pIdx++) {
      var p = pins[pIdx];
      if (!p || (p.kind !== "pc" && p.kind !== "npc" && p.kind !== "kp")) continue;
      if (!isKp && p.hidden) continue;
      if (p.x > 1.005 || p.x < -0.005 || p.y < -0.005 || p.y > 1.005) continue;
      var pzn = String(p.zoneName || "").trim();
      var byName = !!(label && (pzn === label || pzn.indexOf(label + " · ") === 0 || (cleanName && pzn === cleanName)));
      var byId = !!(targetZone && p.zoneId && p.zoneId === targetZone.id);
      var byGeom = !!(targetZone && pointInSnapZone(p.x, p.y, targetZone, 0.004));
      if (byName || byId || byGeom) matchedPins.push(p);
    }
    return { zone: targetZone, label: label, pins: matchedPins };
  }

  function togglePropState(pin) {
    if (!pin || pin.kind !== "prop") return false;
    for (var i = 0; i < PROP_PRESETS.length; i++) {
      var pr = PROP_PRESETS[i];
      if (pr.alt && (pin.icon === pr.icon || (pin.status && pin.status === pr.status))) {
        pin.icon = pr.alt.icon;
        if (!pin.label || pin.label === pr.label) pin.label = pr.alt.label;
        pin.status = pr.alt.status;
        pin.color = pr.alt.color;
        return true;
      }
    }
    return false;
  }

  function resolveDrillTarget(opts) {
    opts = opts || {};
    var curLoc = opts.curLoc || null;
    var locations = Array.isArray(opts.locations) ? opts.locations : [];
    var pin = opts.pin || null;
    var overlay = opts.overlay || null;
    var isKp = !!opts.isKp;
    var curId = curLoc ? curLoc.id : null;

    function hasMap(l) { return !!(l && l.map && l.map.imgId); }
    function findById(id) {
      if (!id) return null;
      for (var i = 0; i < locations.length; i++) {
        if (locations[i] && locations[i].id === id) return locations[i];
      }
      return null;
    }
    function findByName(rawName) {
      var nm = String(rawName || "").trim();
      if (!nm) return null;
      for (var i = 0; i < locations.length; i++) {
        var l = locations[i];
        if (l && l.id !== curId && l.parent === curId && String(l.name || "").trim() === nm) return l;
      }
      for (var j = 0; j < locations.length; j++) {
        var l2 = locations[j];
        if (l2 && l2.id !== curId && String(l2.name || "").trim() === nm) return l2;
      }
      return null;
    }

    if (pin) {
      if (pin.kind === "loc") {
        var locTarget = findById(pin.refId) || findByName(pin.label || pin.liveName);
        if (locTarget && hasMap(locTarget)) return { action: "enter", loc: locTarget };
        if (isKp && locTarget) return { action: "enter_empty_kp", loc: locTarget };
        return { action: "no_map", name: (locTarget && locTarget.name) || pin.label || pin.liveName || "该地点", isBlank: false };
      }
      if (pin.kind === "prop") {
        var propTarget = findByName(pin.label || pin.liveName);
        if (propTarget && hasMap(propTarget)) return { action: "enter", loc: propTarget };
        if (isKp && propTarget) return { action: "enter_empty_kp", loc: propTarget };
        return { action: "no_map", name: pin.label || pin.liveName || "该位置", isBlank: false };
      }
      return { action: "ignore" };
    }

    if (overlay) {
      var ovTarget = findByName(overlay.name);
      if (ovTarget && hasMap(ovTarget)) return { action: "enter", loc: ovTarget };
      if (isKp && ovTarget) return { action: "enter_empty_kp", loc: ovTarget };
      return { action: "no_map", name: overlay.name || "该区域", isBlank: false };
    }

    var children = locations.filter(function (l) {
      return l && curId && l.parent === curId && hasMap(l);
    });
    if (children.length === 1) return { action: "enter", loc: children[0] };
    if (children.length > 1) return { action: "choose", locs: children };
    return { action: "no_map", name: (curLoc && curLoc.name) || "当前地图", isBlank: true };
  }

  var AVATAR_BG_PALETTE = [
    "#235243", "#2b4269", "#5c2a3a", "#5c421d",
    "#3d2e61", "#1d4f5c", "#543b24", "#354f29"
  ];

  function avatarInitials(rawName, fallback) {
    var s = String(rawName || "").trim();
    s = s.replace(/[（(][^）)]*[）)]\s*$/g, "").trim();
    if (s.indexOf("·") > 0) s = s.split("·")[0].trim();
    else if (s.indexOf("•") > 0) s = s.split("•")[0].trim();
    if (!s) return String(fallback || "?").slice(0, 2);
    if (/^[A-Za-z0-9\s._-]+$/.test(s)) {
      var words = s.split(/[\s._-]+/).filter(Boolean);
      if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
      return s.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || String(fallback || "?").slice(0, 2);
    }
    var chars = Array.from(s.replace(/\s+/g, ""));
    return chars.slice(0, 2).join("") || String(fallback || "?").slice(0, 2);
  }

  function avatarColor(rawName, kind, dead) {
    var ring = kind === "pc" ? (dead ? "#9a95a8" : "#6fe3b0")
      : (kind === "npc" ? "#eb857a" : (kind === "kp" ? "#f2cf74" : "#c8a24b"));
    if (dead) return { bg: "#3b3844", fg: "#d6d1e0", ring: ring };
    var key = String(rawName || kind || "coc").trim();
    var h = 2166136261;
    for (var i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    var bg = kind === "kp" ? "#4b3812" : AVATAR_BG_PALETTE[h % AVATAR_BG_PALETTE.length];
    return { bg: bg, fg: "#f9eed4", ring: ring };
  }

  function defaultPinVisual(pin) {
    if (pin.kind === "pc") {
      return { bg: pin.dead ? "#4a4854" : "#1c5b43", border: pin.dead ? "#9a95a8" : "#6fe3b0", icon: pin.dead ? "💀" : (pin.icon || "🕵️") };
    }
    if (pin.kind === "npc") {
      return { bg: "#5d262c", border: pin.color || "#eb857a", icon: pin.icon || "👤" };
    }
    if (pin.kind === "kp") {
      return { bg: "#4b3812", border: pin.color || "#f2cf74", icon: pin.icon || "★" };
    }
    if (pin.kind === "loc") {
      return { bg: "#4e3c14", border: pin.color || "#f0ca6b", icon: pin.icon || "📍" };
    }
    if (pin.kind === "clue") {
      return { bg: "#2b2554", border: pin.color || "#a88ff0", icon: pin.icon || "🔎" };
    }
    return { bg: "#26212e", border: pin.color || "#c8a24b", icon: pin.icon || "📌" };
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  /* ============================================================
     Interactive Canvas Board Instance (used by KP editor & PL/OB viewer)
     ============================================================ */
  function createBoard(canvas, opts) {
    opts = opts || {};
    var ctx = canvas.getContext("2d");
    var fogCanvas = root.document ? root.document.createElement("canvas") : null;
    var fogCtx = fogCanvas ? fogCanvas.getContext("2d") : null;

    var state = {
      map: null,
      img: null,
      imgIdLoaded: "",
      overlayImgs: {}, // imgId -> HTMLImageElement
      avatarImgs: {}, // imgId -> HTMLImageElement
      isKp: !!opts.isKp,
      canAct: opts.canAct !== undefined ? !!opts.canAct : !!opts.isKp,
      showSnapZones: false,
      tool: "select", // select | ping | fog_reveal_rect | fog_hide_rect | fog_reveal_brush | fog_hide_brush
      brushSize: 0.055,
      selectedPinId: null,
      scale: 1,
      tx: 0,
      ty: 0,
      fittedFor: "",
      pings: [], // [{ x, y, label, startedAt, duration }]
      zoneFlashes: [], // [{ zone, label, pinIds, startedAt, duration }]
      drag: null, // active pointer interaction
      hoverPinId: null,
      doodles: [], // ephemeral tactical strokes [{ points:[[x,y],...], color, by, at, ttl }]
      doodleColor: opts.doodleColor || (opts.isKp ? "#ffd666" : "#6ef3d6"),
      doodleBy: opts.doodleBy || "",
      raf: 0,
      fogDirty: true,
      resolvePinMeta: opts.resolvePinMeta || function (p) { return { text: p.label || p.liveName || "", hidden: !!p.hidden, dead: !!p.dead }; },
      getImgData: opts.getImgData || function () { return ""; },
      onSelectPin: opts.onSelectPin || function () {},
      onHoverPin: opts.onHoverPin || function () {},
      onPinActivate: opts.onPinActivate || function () {},
      onPinDblClick: opts.onPinDblClick || function () {},
      onCanvasDblClick: opts.onCanvasDblClick || function () {},
      onViewChange: opts.onViewChange || function () {},
      onMapMutate: opts.onMapMutate || function () {},
      onPinMove: opts.onPinMove || function () {},
      onLockedDragAttempt: opts.onLockedDragAttempt || function () {},
      onPing: opts.onPing || function () {},
      onDoodle: opts.onDoodle || function () {}
    };

    function cssSize() {
      var rect = canvas.getBoundingClientRect();
      return { w: Math.max(100, Math.round(rect.width)), h: Math.max(100, Math.round(rect.height)) };
    }

    function ensureCanvasSize() {
      var sz = cssSize();
      var dpr = Math.min(2, root.devicePixelRatio || 1);
      var rw = Math.round(sz.w * dpr), rh = Math.round(sz.h * dpr);
      if (canvas.width !== rw || canvas.height !== rh) {
        canvas.width = rw;
        canvas.height = rh;
      }
      return { w: sz.w, h: sz.h, dpr: dpr };
    }

    function mapDims() {
      if (state.img && state.img.naturalWidth) return { w: state.img.naturalWidth, h: state.img.naturalHeight };
      if (state.map) return { w: state.map.w || 1600, h: state.map.h || 1000 };
      return { w: 1600, h: 1000 };
    }

    function hasOffMapPins() {
      var pins = (state.map && Array.isArray(state.map.pins)) ? state.map.pins : [];
      return pins.some(function (p) { return p && (p.x > 1.005 || p.x < -0.005); });
    }

    function fitView() {
      var sz = cssSize(), md = mapDims();
      var pad = 20;
      var extraRight = (state.isKp || hasOffMapPins()) ? 0.24 : 0;
      var totalW = md.w * (1 + extraRight);
      var sc = Math.min((sz.w - pad * 2) / totalW, (sz.h - pad * 2) / md.h);
      state.scale = Math.max(0.1, Math.min(3, sc || 1));
      state.tx = (sz.w - totalW * state.scale) / 2;
      state.ty = (sz.h - md.h * state.scale) / 2;
      scheduleDraw();
    }

    function zoomBy(factor, cx, cy) {
      var sz = cssSize();
      var px = (cx == null) ? sz.w / 2 : cx;
      var py = (cy == null) ? sz.h / 2 : cy;
      var next = Math.max(0.15, Math.min(6, state.scale * factor));
      var ratio = next / state.scale;
      state.tx = px - (px - state.tx) * ratio;
      state.ty = py - (py - state.ty) * ratio;
      state.scale = next;
      scheduleDraw();
    }

    function screenToNorm(sx, sy) {
      var md = mapDims();
      var mx = (sx - state.tx) / state.scale;
      var my = (sy - state.ty) / state.scale;
      return { x: mx / md.w, y: my / md.h, inBounds: mx >= 0 && my >= 0 && mx <= md.w && my <= md.h };
    }

    function normToScreen(nx, ny) {
      var md = mapDims();
      return { x: state.tx + nx * md.w * state.scale, y: state.ty + ny * md.h * state.scale };
    }

    function loadImgIfNeeded() {
      var m = state.map;
      if (!m || !m.imgId) { state.img = null; state.imgIdLoaded = ""; return; }
      var dataUrl = state.getImgData(m.imgId);
      if (!dataUrl) {
        if (state.imgIdLoaded !== "") { state.img = null; state.imgIdLoaded = ""; }
        return;
      }
      if (state.imgIdLoaded === m.imgId && state.img) return;
      state.imgIdLoaded = m.imgId;
      var im = new root.Image();
      im.onload = function () {
        if (state.map && state.map.imgId === m.imgId) {
          state.img = im;
          if (state.fittedFor !== m.imgId) {
            state.fittedFor = m.imgId;
            fitView();
          }
          state.fogDirty = true;
          scheduleDraw();
        }
      };
      im.src = dataUrl;
    }

    function rebuildFog() {
      if (!fogCanvas || !fogCtx || !state.map || !state.map.fog || !state.map.fog.enabled) return;
      var md = mapDims();
      var maxFogSide = 1280;
      var sc = Math.min(1, maxFogSide / Math.max(md.w, md.h));
      var fw = Math.max(64, Math.round(md.w * sc)), fh = Math.max(64, Math.round(md.h * sc));
      if (fogCanvas.width !== fw || fogCanvas.height !== fh) {
        fogCanvas.width = fw;
        fogCanvas.height = fh;
      }
      fogCtx.save();
      fogCtx.globalCompositeOperation = "source-over";
      fogCtx.clearRect(0, 0, fw, fh);
      fogCtx.fillStyle = state.isKp ? "rgba(10, 8, 16, 0.58)" : "rgba(8, 7, 13, 0.985)";
      fogCtx.fillRect(0, 0, fw, fh);

      var ops = state.map.fog.ops || [];
      for (var i = 0; i < ops.length; i++) {
        applyFogOp(fogCtx, ops[i], fw, fh, state.isKp);
      }
      fogCtx.restore();
      state.fogDirty = false;
    }

    function applyFogOp(fctx, op, fw, fh, isKp) {
      if (!op) return;
      fctx.save();
      if (op.mode === "hide") {
        fctx.globalCompositeOperation = "source-over";
        fctx.fillStyle = isKp ? "rgba(10, 8, 16, 0.58)" : "rgba(8, 7, 13, 0.985)";
        fctx.strokeStyle = fctx.fillStyle;
      } else {
        fctx.globalCompositeOperation = "destination-out";
        fctx.fillStyle = "rgba(0,0,0,1)";
        fctx.strokeStyle = "rgba(0,0,0,1)";
      }
      if (op.shape === "rect") {
        fctx.fillRect(op.x * fw, op.y * fh, op.w * fw, op.h * fh);
      } else if (op.shape === "circle") {
        var r = op.r * Math.min(fw, fh);
        fctx.beginPath();
        fctx.arc(op.x * fw, op.y * fh, r, 0, Math.PI * 2);
        fctx.fill();
      } else if (op.shape === "path" && op.pts && op.pts.length) {
        var rad = (op.r || 0.055) * Math.min(fw, fh);
        fctx.lineCap = "round";
        fctx.lineJoin = "round";
        fctx.lineWidth = rad * 2;
        if (op.pts.length === 1) {
          fctx.beginPath();
          fctx.arc(op.pts[0][0] * fw, op.pts[0][1] * fh, rad, 0, Math.PI * 2);
          fctx.fill();
        } else {
          fctx.beginPath();
          fctx.moveTo(op.pts[0][0] * fw, op.pts[0][1] * fh);
          for (var j = 1; j < op.pts.length; j++) fctx.lineTo(op.pts[j][0] * fw, op.pts[j][1] * fh);
          fctx.stroke();
        }
      }
      fctx.restore();
    }

    function hitPin(sx, sy) {
      if (!state.map || !Array.isArray(state.map.pins)) return null;
      var pins = state.map.pins;
      for (var i = pins.length - 1; i >= 0; i--) {
        var p = pins[i];
        var pt = normToScreen(p.x, p.y);
        var dx = sx - pt.x, dy = sy - pt.y;
        if (dx * dx + dy * dy <= 24 * 24) return p;
      }
      return null;
    }

    function loadAvatarImg(imgId) {
      if (!imgId || !root.Image) return null;
      var cached = state.avatarImgs[imgId];
      if (cached) return (cached.complete && cached.naturalWidth > 0) ? cached : null;
      var data = state.getImgData(imgId);
      if (!data) return null;
      var im = new root.Image();
      state.avatarImgs[imgId] = im;
      im.onload = function () { scheduleDraw(); };
      im.onerror = function () { delete state.avatarImgs[imgId]; };
      im.src = data;
      return (im.complete && im.naturalWidth > 0) ? im : null;
    }

    function drawPin(p) {
      var meta = state.resolvePinMeta(p) || {};
      var isDead = !!(meta.dead || p.dead);
      var vis = defaultPinVisual({ kind: p.kind, color: p.color, icon: p.icon, dead: isDead });
      var pt = normToScreen(p.x, p.y);
      var selected = p.id === state.selectedPinId;
      var hovered = p.id === state.hoverPinId;
      var isHidden = !!meta.hidden || !!p.hidden;
      var hasSubMap = p.kind === "loc" && !!(meta.hasMap || p.hasMap);
      var isAvatarPin = (p.kind === "pc" || p.kind === "npc" || p.kind === "kp");

      ctx.save();
      if (isHidden && state.isKp) ctx.globalAlpha = 0.72;

      var rad = isAvatarPin
        ? (selected ? 22 : (hovered ? 20.5 : 19))
        : (selected ? 20 : (hovered ? 19 : 17));

      // 1. High-contrast outer dark halo + golden combat active-turn ring
      if (meta.isCombatActive) {
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad + 9.5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 214, 92, 0.24)";
        ctx.fill();
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = "#ffe066";
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rad + 5, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(8, 6, 12, 0.76)";
      ctx.fill();

      // 2. Outer attention ring (for KP: unmistakable emerald solid ring for PUBLIC vs vivid purple dashed ring for NON-PUBLIC)
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rad + 3.8, 0, Math.PI * 2);
      ctx.lineWidth = selected ? 2.8 : (state.isKp ? 2.2 : (hovered || hasSubMap ? 2 : 1.5));
      if (isHidden && state.isKp) ctx.setLineDash([4, 3]);
      ctx.strokeStyle = selected
        ? "#ffe48f"
        : (state.isKp
            ? (isHidden ? "#c084fc" : "#4ee09e")
            : (hasSubMap ? "#ffd86b" : vis.border));
      ctx.stroke();
      ctx.setLineDash([]);

      if (isAvatarPin) {
        var avId = meta.avatar || p.avatar || "";
        var avImg = avId ? loadAvatarImg(avId) : null;
        var dispName = meta.text || p.liveName || p.label || (p.kind === "kp" ? "KP" : (p.kind === "pc" ? "调查员" : "NPC"));
        var pal = avatarColor(dispName, p.kind, isDead);

        // 3a. Circular clip for portrait photo OR default name-image
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad - 0.8, 0, Math.PI * 2);
        ctx.clip();

        if (avImg) {
          var iw = avImg.naturalWidth || avImg.width;
          var ih = avImg.naturalHeight || avImg.height;
          var side = Math.min(iw, ih);
          var sx = Math.max(0, (iw - side) / 2);
          // Bias slightly upward on vertical portraits so the face sits centered in the circular pin
          var sy = ih > iw ? Math.max(0, (ih - side) * 0.2) : Math.max(0, (ih - side) / 2);
          ctx.drawImage(avImg, sx, sy, side, side, pt.x - rad, pt.y - rad, rad * 2, rad * 2);
          if (isDead) {
            ctx.fillStyle = "rgba(22, 20, 30, 0.56)";
            ctx.fillRect(pt.x - rad, pt.y - rad, rad * 2, rad * 2);
          }
        } else {
          // Default circular name-avatar image (名字图片)
          var grad = ctx.createRadialGradient(pt.x - rad * 0.3, pt.y - rad * 0.35, 2, pt.x, pt.y, rad * 1.1);
          grad.addColorStop(0, "rgba(255,255,255,0.16)");
          grad.addColorStop(1, "rgba(0,0,0,0.22)");
          ctx.fillStyle = pal.bg;
          ctx.fillRect(pt.x - rad, pt.y - rad, rad * 2, rad * 2);
          ctx.fillStyle = grad;
          ctx.fillRect(pt.x - rad, pt.y - rad, rad * 2, rad * 2);

          var abbr = avatarInitials(dispName, p.kind === "kp" ? "KP" : (p.kind === "pc" ? "PL" : "NP"));
          var fSize = abbr.length <= 1 ? Math.round(rad * 0.82) : Math.round(rad * 0.64);
          ctx.font = "700 " + fSize + "px 'Microsoft YaHei','PingFang SC',sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = pal.fg;
          ctx.fillText(abbr, pt.x, pt.y + 1);
        }
        ctx.restore();

        // 3b. Bold role-colored outer ring + inner rim
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.lineWidth = selected ? 3.2 : (hovered ? 2.8 : 2.5);
        if (isHidden) ctx.setLineDash([4, 3]);
        ctx.strokeStyle = selected ? "#fff2bf" : vis.border;
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad - 2, 0, Math.PI * 2);
        ctx.lineWidth = 0.9;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
        ctx.stroke();

        if (isDead) {
          ctx.beginPath();
          ctx.arc(pt.x + rad - 2, pt.y + rad - 2, 7.5, 0, Math.PI * 2);
          ctx.fillStyle = "#1c1824";
          ctx.fill();
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = "#d96b6b";
          ctx.stroke();
          ctx.font = "10px 'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = "#fff";
          ctx.fillText("💀", pt.x + rad - 2, pt.y + rad - 1.5);
        }
      } else {
        // 3. Main circular badge fill + bold bright border circle
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.fillStyle = vis.bg;
        ctx.fill();
        ctx.lineWidth = selected ? 3.2 : (hovered ? 2.8 : 2.4);
        if (isHidden) ctx.setLineDash([4, 3]);
        ctx.strokeStyle = selected ? "#fff2bf" : vis.border;
        ctx.stroke();
        ctx.setLineDash([]);

        // 4. Crisp inner white highlight rim for unmistakable readability
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad - 2, 0, Math.PI * 2);
        ctx.lineWidth = 0.9;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
        ctx.stroke();

        // 5. Centered small icon
        ctx.font = (selected ? 18 : 16) + "px 'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#fff";
        ctx.fillText(vis.icon, pt.x, pt.y + 1);
      }

      if (p.locked) {
        ctx.beginPath();
        ctx.arc(pt.x - rad + 2, pt.y - rad + 2, 7.5, 0, Math.PI * 2);
        ctx.fillStyle = "#1d1826";
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = "#f2cf74";
        ctx.stroke();
        ctx.font = "9px 'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#ffe699";
        ctx.fillText("🔒", pt.x - rad + 2, pt.y - rad + 2.5);
      }
      if (meta.factionColor) {
        // Crisp colored combat faction pennant flag at bottom-left of token
        ctx.save();
        ctx.globalAlpha = 1;
        var fx = pt.x - rad - 1;
        var fy = pt.y + rad + 2;
        ctx.beginPath();
        ctx.arc(fx + 5, fy - 7, 9.5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(12, 10, 18, 0.92)";
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = meta.factionColor;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(fx + 1.5, fy - 1.5);
        ctx.lineTo(fx + 1.5, fy - 13);
        ctx.lineWidth = 1.7;
        ctx.strokeStyle = "#f4f0e6";
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(fx + 2.2, fy - 13);
        ctx.lineTo(fx + 12.2, fy - 9.8);
        ctx.lineTo(fx + 2.2, fy - 6.2);
        ctx.closePath();
        ctx.fillStyle = meta.factionColor;
        ctx.fill();
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();
        ctx.restore();
      }
      if (state.isKp) {
        ctx.save();
        ctx.globalAlpha = 1;
        var bx = pt.x + rad - 1;
        var by = pt.y - rad + 1;
        ctx.beginPath();
        ctx.arc(bx, by, 8.2, 0, Math.PI * 2);
        ctx.fillStyle = isHidden ? "#2f154a" : "#123c2a";
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = isHidden ? "#d8b4fe" : "#5ef2ae";
        ctx.stroke();
        ctx.font = "700 9.5px 'Microsoft YaHei','PingFang SC',sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = isHidden ? "#f3e5ff" : "#c7ffe5";
        ctx.fillText(isHidden ? "隐" : "公", bx, by + 0.5);
        ctx.restore();
      }
      if (hasSubMap) {
        ctx.beginPath();
        ctx.arc(pt.x + rad - 2, pt.y + rad - 2, 7, 0, Math.PI * 2);
        ctx.fillStyle = "#221a0b";
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = "#ffd86b";
        ctx.stroke();
        ctx.font = "700 9px sans-serif";
        ctx.fillStyle = "#ffe699";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("▸", pt.x + rad - 1.5, pt.y + rad - 1.5);
      }
      ctx.restore();
    }

    function drawPings(now) {
      var alive = [];
      for (var i = 0; i < state.pings.length; i++) {
        var pg = state.pings[i];
        var age = now - pg.startedAt;
        if (age < 0 || age > pg.duration) continue;
        alive.push(pg);
        var t = age / pg.duration;
        var pt = normToScreen(pg.x, pg.y);
        for (var ring = 0; ring < 3; ring++) {
          var rt = (t * 2.2 - ring * 0.28);
          if (rt <= 0 || rt >= 1) continue;
          var r = 10 + rt * 74;
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.lineWidth = 3 * (1 - rt) + 1;
          ctx.strokeStyle = "rgba(245, 206, 98, " + ((1 - rt) * 0.92).toFixed(3) + ")";
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 232, 148, " + (1 - t * 0.6).toFixed(3) + ")";
        ctx.fill();
        if (pg.label) {
          ctx.font = "600 12px 'Microsoft YaHei', sans-serif";
          ctx.fillStyle = "rgba(255, 234, 165, " + (1 - t * 0.7).toFixed(3) + ")";
          ctx.textAlign = "center";
          ctx.fillText(pg.label, pt.x, pt.y - 16);
        }
        ctx.restore();
      }
      state.pings = alive;
      return alive.length > 0;
    }

    function draw() {
      state.raf = 0;
      var sz = ensureCanvasSize();
      ctx.save();
      ctx.scale(sz.dpr, sz.dpr);
      ctx.fillStyle = "#0e0c14";
      ctx.fillRect(0, 0, sz.w, sz.h);

      // Subtle background grid
      ctx.strokeStyle = "rgba(200,162,75,0.05)";
      ctx.lineWidth = 1;
      for (var gx = 0; gx < sz.w; gx += 32) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, sz.h); ctx.stroke(); }
      for (var gy = 0; gy < sz.h; gy += 32) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(sz.w, gy); ctx.stroke(); }

      if (!state.map) {
        ctx.fillStyle = "#8a8298";
        ctx.font = "14px 'Microsoft YaHei', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(state.isKp ? "当前地点还没有导入底图，点击上方「导入底图」上传大地图或场景平面图" : "当前地点暂无地图", sz.w / 2, sz.h / 2);
        ctx.restore();
        return;
      }

      loadImgIfNeeded();
      var md = mapDims();
      var dw = md.w * state.scale, dh = md.h * state.scale;

      if (state.img) {
        ctx.drawImage(state.img, state.tx, state.ty, dw, dh);
      } else {
        ctx.fillStyle = "#191522";
        ctx.fillRect(state.tx, state.ty, dw, dh);
        ctx.strokeStyle = "rgba(200,162,75,0.35)";
        ctx.strokeRect(state.tx, state.ty, dw, dh);
        ctx.fillStyle = "#b7ab94";
        ctx.font = "14px 'Microsoft YaHei', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("⏳ 正在同步底图…", state.tx + dw / 2, state.ty + dh / 2);
      }

      // Off-map staging tray right beside the map (newly created tokens spawn here and drag onto the map)
      if (state.isKp || hasOffMapPins()) {
        var trayX = state.tx + dw * 1.025;
        var trayY = state.ty + dh * 0.015;
        var trayW = Math.max(88, dw * 0.21);
        var trayH = Math.max(120, dh * 0.97);
        ctx.save();
        roundRectPath(ctx, trayX, trayY, trayW, trayH, 10);
        ctx.fillStyle = "rgba(26, 21, 36, 0.72)";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = "rgba(200, 162, 75, 0.48)";
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = "600 11.5px 'Microsoft YaHei', sans-serif";
        ctx.fillStyle = "rgba(242, 207, 116, 0.85)";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText("♟ 棋子备选区", trayX + trayW / 2, trayY + 8);
        ctx.font = "10.5px 'Microsoft YaHei', sans-serif";
        ctx.fillStyle = "rgba(184, 174, 200, 0.72)";
        ctx.fillText("拖进地图 · 放好可锁", trayX + trayW / 2, trayY + 24);
        ctx.restore();
      }

      // Secret area / hidden room overlays (revealed pop seamlessly onto base map;
      // unrevealed are NEVER drawn for PL and show an unmistakable purple dashed lock frame for KP)
      var overlays = Array.isArray(state.map.overlays) ? state.map.overlays : [];
      for (var oi = 0; oi < overlays.length; oi++) {
        var ov = overlays[oi];
        if (!ov || !ov.imgId) continue;
        if (!ov.revealed && !state.isKp) continue;
        var oim = state.overlayImgs[ov.imgId];
        if (!oim) {
          var odata = state.getImgData(ov.imgId);
          if (odata) {
            (function (oid, src) {
              var im = new root.Image();
              im.onload = function () { state.overlayImgs[oid] = im; scheduleDraw(); };
              im.src = src;
              state.overlayImgs[oid] = im;
            })(ov.imgId, odata);
            oim = state.overlayImgs[ov.imgId];
          }
        }
        var ox = state.tx + ov.x * dw;
        var oy = state.ty + ov.y * dh;
        var ow = ov.w * dw;
        var oh = ov.h * dh;
        ctx.save();
        if (oim && oim.complete && oim.naturalWidth) {
          ctx.globalAlpha = ov.revealed ? 1 : 0.56;
          ctx.drawImage(oim, ox, oy, ow, oh);
        }
        if (!ov.revealed && state.isKp) {
          ctx.globalAlpha = 1;
          ctx.fillStyle = "rgba(130, 82, 210, 0.14)";
          ctx.fillRect(ox, oy, ow, oh);
          ctx.strokeStyle = "rgba(196, 150, 255, 0.92)";
          ctx.lineWidth = 2;
          ctx.setLineDash([7, 5]);
          ctx.strokeRect(ox, oy, ow, oh);
          ctx.setLineDash([]);
          var otag = "🔒 未公开：" + (ov.name || "隐藏区域");
          ctx.font = "600 11.5px 'Microsoft YaHei', sans-serif";
          var otw = ctx.measureText(otag).width;
          var obw = otw + 14, obh = 20;
          var obx = ox + 4, oby = Math.max(8, oy - obh - 4);
          roundRectPath(ctx, obx, oby, obw, obh, 5);
          ctx.fillStyle = "rgba(32, 16, 54, 0.94)";
          ctx.fill();
          ctx.strokeStyle = "rgba(196, 150, 255, 0.85)";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = "#ecd8ff";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(otag, obx + 7, oby + obh / 2 + 0.5);
        }
        ctx.restore();
      }

      // KP optional overview of all imported/synthetic snap zones
      if (state.isKp && state.showSnapZones) {
        var allZones = collectVisibleSnapZones(state.map, null, true);
        ctx.save();
        for (var szi = 0; szi < allZones.length; szi++) {
          var az = allZones[szi];
          var azx = state.tx + az.x * dw;
          var azy = state.ty + az.y * dh;
          var azw = az.w * dw;
          var azh = az.h * dh;
          ctx.fillStyle = az.secretGroup ? "rgba(186, 134, 255, 0.11)" : "rgba(64, 220, 255, 0.09)";
          ctx.strokeStyle = az.secretGroup ? "rgba(196, 150, 255, 0.72)" : "rgba(64, 220, 255, 0.68)";
          ctx.lineWidth = 1.4;
          ctx.setLineDash([5, 4]);
          if (az.shape === "ellipse") {
            ctx.beginPath();
            ctx.ellipse(azx + azw / 2, azy + azh / 2, Math.max(6, azw / 2), Math.max(6, azh / 2), 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else {
            roundRectPath(ctx, azx, azy, Math.max(10, azw), Math.max(10, azh), 5);
            ctx.fill();
            ctx.stroke();
          }
          ctx.setLineDash([]);
          var zLabel = "🧲 " + az.name;
          ctx.font = "600 11px 'Microsoft YaHei', sans-serif";
          var ztw = ctx.measureText(zLabel).width;
          var zbw = ztw + 10, zbh = 18;
          roundRectPath(ctx, azx + 3, azy + 3, zbw, zbh, 4);
          ctx.fillStyle = "rgba(14, 18, 28, 0.82)";
          ctx.fill();
          ctx.fillStyle = az.secretGroup ? "#e6d0ff" : "#8cebff";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(zLabel, azx + 8, azy + 3 + zbh / 2 + 0.5);
        }
        ctx.restore();
      }

      // Live snap-zone highlight when dragging a token over a room / landmark / labeled item
      if (state.drag && state.drag.mode === "pin" && state.drag.moved && state.drag.skipSnap) {
        var freePt = normToScreen(state.drag.pin.x, state.drag.pin.y);
        ctx.save();
        var fTag = "🔓 Alt 自由落位（跳过吸附）";
        ctx.font = "600 11.5px 'Microsoft YaHei', sans-serif";
        var ftw = ctx.measureText(fTag).width;
        var fbw = ftw + 14, fbh = 20;
        var fbx = Math.max(8, Math.min(sz.w - fbw - 8, freePt.x - fbw / 2));
        var fby = Math.max(8, freePt.y - 46);
        roundRectPath(ctx, fbx, fby, fbw, fbh, 5);
        ctx.fillStyle = "rgba(18, 24, 34, 0.92)";
        ctx.fill();
        ctx.strokeStyle = "#8cebff";
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.fillStyle = "#b8f4ff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(fTag, fbx + fbw / 2, fby + fbh / 2 + 0.5);
        ctx.restore();
      } else if (state.drag && state.drag.mode === "pin" && state.drag.moved && state.drag.snapPreview && state.drag.snapPreview.zone) {
        var spz = state.drag.snapPreview.zone;
        var spx = state.tx + spz.x * dw;
        var spy = state.ty + spz.y * dh;
        var spw = spz.w * dw;
        var sph = spz.h * dh;
        ctx.save();
        ctx.fillStyle = "rgba(242, 207, 116, 0.16)";
        ctx.strokeStyle = "#ffd96e";
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 4]);
        if (spz.shape === "ellipse") {
          ctx.beginPath();
          ctx.ellipse(spx + spw / 2, spy + sph / 2, Math.max(8, spw / 2), Math.max(8, sph / 2), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          roundRectPath(ctx, spx, spy, Math.max(12, spw), Math.max(12, sph), 6);
          ctx.fill();
          ctx.stroke();
        }
        ctx.setLineDash([]);
        // Ghost landing ring if anti-overlap slot differs from cursor
        if (state.drag.snapPreview.nudged) {
          var gPt = normToScreen(state.drag.snapPreview.x, state.drag.snapPreview.y);
          ctx.beginPath();
          ctx.arc(gPt.x, gPt.y, 19, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(111, 227, 176, 0.9)";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        var snapTag = "🧲 吸附至：" + (state.drag.snapPreview.zoneName || spz.name);
        ctx.font = "600 12px 'Microsoft YaHei', sans-serif";
        var stw = ctx.measureText(snapTag).width;
        var sbw = stw + 16, sbh = 22;
        var sbx = Math.max(8, Math.min(sz.w - sbw - 8, spx + spw / 2 - sbw / 2));
        var sby = Math.max(8, spy - sbh - 6);
        roundRectPath(ctx, sbx, sby, sbw, sbh, 6);
        ctx.fillStyle = "rgba(26, 20, 12, 0.94)";
        ctx.fill();
        ctx.strokeStyle = "#ffd96e";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = "#ffe89e";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(snapTag, sbx + sbw / 2, sby + sbh / 2 + 0.5);
        ctx.restore();
      }

      var fogOn = !!(state.map.fog && state.map.fog.enabled);
      if (fogOn && state.fogDirty) rebuildFog();

      var pins = state.map.pins || [];

      if (meta.factionColor) {
        // Crisp colored combat faction pennant flag at bottom-left of token
        ctx.save();
        ctx.globalAlpha = 1;
        var fx = pt.x - rad - 1;
        var fy = pt.y + rad + 2;
        ctx.beginPath();
        ctx.arc(fx + 5, fy - 7, 9.5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(12, 10, 18, 0.92)";
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = meta.factionColor;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(fx + 1.5, fy - 1.5);
        ctx.lineTo(fx + 1.5, fy - 13);
        ctx.lineWidth = 1.7;
        ctx.strokeStyle = "#f4f0e6";
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(fx + 2.2, fy - 13);
        ctx.lineTo(fx + 12.2, fy - 9.8);
        ctx.lineTo(fx + 2.2, fy - 6.2);
        ctx.closePath();
        ctx.fillStyle = meta.factionColor;
        ctx.fill();
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();
        ctx.restore();
      }
      if (state.isKp) {
        // KP sees semi-transparent fog below pins so all pins remain crisp & draggable
        if (fogOn && fogCanvas) ctx.drawImage(fogCanvas, state.tx, state.ty, dw, dh);
        for (var i = 0; i < pins.length; i++) drawPin(pins[i]);
      } else {
        // PL/OB: non-PC pins sit beneath Fog of War (so fog hides unexplored rooms' markers);
        // PC tokens stay above Fog so players never lose sight of their own position
        for (var a = 0; a < pins.length; a++) if (pins[a].kind !== "pc") drawPin(pins[a]);
        if (fogOn && fogCanvas) ctx.drawImage(fogCanvas, state.tx, state.ty, dw, dh);
        for (var b = 0; b < pins.length; b++) if (pins[b].kind === "pc") drawPin(pins[b]);
      }

      // Live fog drag preview (KP rect tool)
      if (state.drag && (state.drag.mode === "fog_reveal_rect" || state.drag.mode === "fog_hide_rect")) {
        var p0 = normToScreen(Math.min(state.drag.x0, state.drag.x1), Math.min(state.drag.y0, state.drag.y1));
        var p1 = normToScreen(Math.max(state.drag.x0, state.drag.x1), Math.max(state.drag.y0, state.drag.y1));
        ctx.save();
        ctx.strokeStyle = state.drag.mode === "fog_reveal_rect" ? "#6fe3b0" : "#e07a6c";
        ctx.fillStyle = state.drag.mode === "fog_reveal_rect" ? "rgba(111,227,176,0.16)" : "rgba(224,122,108,0.18)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
        ctx.strokeRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
        ctx.restore();
      }

      var now = Date.now();
      var hasAnim = drawPings(now);
      if (drawZoneFlashes(now, dw, dh)) hasAnim = true;
      if (drawDoodles(now)) hasAnim = true;
      ctx.restore();
      state.onViewChange();
      if (hasAnim) scheduleDraw();
    }

    function drawZoneFlashes(now, dw, dh) {
      var list = state.zoneFlashes || [];
      if (!list.length) return false;
      var alive = [];
      for (var i = 0; i < list.length; i++) {
        var fl = list[i];
        var age = now - fl.startedAt;
        if (age < 0 || age > fl.duration) continue;
        alive.push(fl);
        var t = age / fl.duration;
        var pulse = 0.55 + 0.45 * Math.sin(age / 130);
        var alpha = (t > 0.72 ? (1 - t) / 0.28 : 1) * (0.65 + 0.35 * pulse);

        ctx.save();
        if (fl.zone) {
          var z = fl.zone;
          var zx = state.tx + z.x * dw;
          var zy = state.ty + z.y * dh;
          var zw = z.w * dw;
          var zh = z.h * dh;
          ctx.fillStyle = "rgba(64, 220, 255, " + (alpha * 0.2).toFixed(3) + ")";
          ctx.strokeStyle = "rgba(255, 222, 118, " + alpha.toFixed(3) + ")";
          ctx.lineWidth = 3;
          if (z.shape === "ellipse") {
            ctx.beginPath();
            ctx.ellipse(zx + zw / 2, zy + zh / 2, Math.max(8, zw / 2), Math.max(8, zh / 2), 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else {
            roundRectPath(ctx, zx, zy, Math.max(12, zw), Math.max(12, zh), 7);
            ctx.fill();
            ctx.stroke();
          }
          var ftag = "📍 " + fl.label + "（同区 " + fl.pinIds.length + " 人）";
          ctx.font = "700 12px 'Microsoft YaHei', sans-serif";
          var ftw = ctx.measureText(ftag).width;
          var fbw = ftw + 16, fbh = 22;
          var fbx = Math.max(8, zx + zw / 2 - fbw / 2);
          var fby = Math.max(8, zy - fbh - 6);
          roundRectPath(ctx, fbx, fby, fbw, fbh, 6);
          ctx.fillStyle = "rgba(18, 22, 34, " + Math.min(0.95, alpha + 0.2).toFixed(3) + ")";
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 222, 118, " + alpha.toFixed(3) + ")";
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = "#ffe89e";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(ftag, fbx + fbw / 2, fby + fbh / 2 + 0.5);
        }

        // Pulsing highlight rings around every co-located token
        var pins = (state.map && state.map.pins) || [];
        for (var j = 0; j < pins.length; j++) {
          var p = pins[j];
          if (!p || fl.pinIds.indexOf(p.id) < 0) continue;
          var pt = normToScreen(p.x, p.y);
          var r = 24 + pulse * 10;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(111, 227, 176, " + alpha.toFixed(3) + ")";
          ctx.lineWidth = 3;
          ctx.stroke();
        }
        ctx.restore();
      }
      state.zoneFlashes = alive;
      return alive.length > 0;
    }

    function flashZone(zoneId, zoneName) {
      if (!state.map) return { zone: null, label: zoneName || "", pins: [] };
      var res = findCoLocatedPins(state.map, zoneId, zoneName, { isKp: state.isKp });
      state.zoneFlashes.push({
        zone: res.zone,
        label: res.label,
        pinIds: res.pins.map(function (p) { return p.id; }),
        startedAt: Date.now(),
        duration: 2800
      });
      if (state.zoneFlashes.length > 4) state.zoneFlashes.shift();
      scheduleDraw();
      return res;
    }

    function drawDoodles(now) {
      var active = [];
      var list = state.doodles || [];
      for (var i = 0; i < list.length; i++) {
        var st = list[i];
        var ttl = st.ttl || 10000;
        var age = now - (st.at || now);
        if (age > ttl) continue;
        active.push(st);
        var pts = st.points || [];
        if (pts.length < 2) continue;
        var alpha = age > (ttl - 2200) ? Math.max(0, (ttl - age) / 2200) : 1;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        for (var j = 0; j < pts.length; j++) {
          var sp = normToScreen(pts[j][0], pts[j][1]);
          if (j === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        }
        ctx.strokeStyle = "rgba(10, 8, 14, 0.78)";
        ctx.lineWidth = 6.5;
        ctx.stroke();
        ctx.strokeStyle = st.color || "#ffd666";
        ctx.lineWidth = 3.2;
        ctx.stroke();
        if (st.by) {
          var end = normToScreen(pts[pts.length - 1][0], pts[pts.length - 1][1]);
          ctx.font = "600 11px system-ui, -apple-system, sans-serif";
          ctx.fillStyle = "rgba(12, 10, 18, 0.85)";
          var tw = ctx.measureText(st.by).width + 10;
          ctx.fillRect(end.x + 6, end.y - 9, tw, 18);
          ctx.fillStyle = st.color || "#ffd666";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(st.by, end.x + 11, end.y);
        }
        ctx.restore();
      }
      state.doodles = active;
      return active.length > 0;
    }

    function addDoodle(stroke) {
      if (!stroke || !Array.isArray(stroke.points) || stroke.points.length < 2) return;
      state.doodles.push({
        points: stroke.points.slice(0, 120),
        color: stroke.color || "#ffd666",
        by: String(stroke.by || "").slice(0, 20),
        at: Date.now(),
        ttl: stroke.ttl || 10000
      });
      if (state.doodles.length > 32) state.doodles.shift();
      scheduleDraw();
    }

    function clearDoodles() {
      state.doodles = [];
      scheduleDraw();
    }

    function scheduleDraw() {
      if (state.raf) return;
      if (typeof root.requestAnimationFrame === "function") {
        state.raf = root.requestAnimationFrame(draw);
      } else {
        draw();
      }
    }

    function pointerPos(ev) {
      var rect = canvas.getBoundingClientRect();
      var cx = ev.touches && ev.touches[0] ? ev.touches[0].clientX : ev.clientX;
      var cy = ev.touches && ev.touches[0] ? ev.touches[0].clientY : ev.clientY;
      return { x: cx - rect.left, y: cy - rect.top };
    }

    function onDown(ev) {
      if (!state.map) return;
      if (ev.button === 2) return; // contextmenu handled separately
      var pt = pointerPos(ev);
      var nm = screenToNorm(pt.x, pt.y);

      if (state.tool === "doodle") {
        if (nm.inBounds) {
          var stroke = {
            points: [[r4(clamp01(nm.x)), r4(clamp01(nm.y))]],
            color: state.doodleColor || (state.isKp ? "#ffd666" : "#6ef3d6"),
            by: state.doodleBy || "",
            at: Date.now(),
            ttl: 10000
          };
          state.doodles.push(stroke);
          state.drag = { mode: "doodle", stroke: stroke };
          scheduleDraw();
        }
        return;
      }

      if (state.isKp && (state.tool === "ping" || ev.shiftKey)) {
        if (nm.inBounds) {
          var nx = clamp01(nm.x), ny = clamp01(nm.y);
          addPing(nx, ny, "🎯 守密人指点");
          state.onPing(nx, ny);
        }
        return;
      }

      if (state.isKp && (state.tool === "fog_reveal_rect" || state.tool === "fog_hide_rect")) {
        state.drag = { mode: state.tool, x0: clamp01(nm.x), y0: clamp01(nm.y), x1: clamp01(nm.x), y1: clamp01(nm.y) };
        scheduleDraw();
        return;
      }

      if (state.isKp && (state.tool === "fog_reveal_brush" || state.tool === "fog_hide_brush")) {
        var op = {
          mode: state.tool === "fog_hide_brush" ? "hide" : "reveal",
          shape: "path",
          r: state.brushSize,
          pts: [[clamp01(nm.x), clamp01(nm.y)]]
        };
        state.map.fog = state.map.fog || { enabled: true, ops: [] };
        state.map.fog.enabled = true;
        state.map.fog.ops.push(op);
        state.drag = { mode: state.tool, op: op };
        state.fogDirty = true;
        scheduleDraw();
        return;
      }

      var hit = hitPin(pt.x, pt.y);
      if (hit) {
        state.selectedPinId = hit.id;
        state.onSelectPin(hit);
        if (canDragPin(hit, { isKp: state.isKp, canAct: state.canAct })) {
          state.drag = { mode: "pin", pin: hit, startSx: pt.x, startSy: pt.y, moved: false };
        } else if (hit.locked && canToggleLockPin(hit, { isKp: state.isKp, canAct: state.canAct })) {
          state.drag = { mode: "pin_locked", pin: hit, startSx: pt.x, startSy: pt.y, moved: false, warned: false };
        } else {
          state.drag = { mode: "pin_tap", pin: hit, startSx: pt.x, startSy: pt.y, moved: false };
        }
        scheduleDraw();
        return;
      }

      if (state.selectedPinId) {
        state.selectedPinId = null;
        state.onSelectPin(null);
      }
      state.drag = { mode: "pan", startSx: pt.x, startSy: pt.y, origTx: state.tx, origTy: state.ty };
      canvas.style.cursor = "grabbing";
      scheduleDraw();
    }

    function onMove(ev) {
      if (!state.map) return;
      var pt = pointerPos(ev);
      if (!state.drag) {
        var h = hitPin(pt.x, pt.y);
        var hid = h ? h.id : null;
        if (hid !== state.hoverPinId) {
          state.hoverPinId = hid;
          canvas.style.cursor = state.tool === "doodle" ? "crosshair" : (hid ? "pointer" : (state.isKp && state.tool !== "select" ? "crosshair" : "grab"));
          state.onHoverPin(h || null);
          scheduleDraw();
        }
        return;
      }
      if (ev.cancelable) ev.preventDefault();
      var d = state.drag;
      if (d.mode === "doodle") {
        var dnm = screenToNorm(pt.x, pt.y);
        var dnx = r4(clamp01(dnm.x)), dny = r4(clamp01(dnm.y));
        var dlast = d.stroke.points[d.stroke.points.length - 1];
        if (!dlast || Math.hypot(dnx - dlast[0], dny - dlast[1]) >= 0.006) {
          d.stroke.points.push([dnx, dny]);
          d.stroke.at = Date.now();
          if (d.stroke.points.length > 120) d.stroke.points = d.stroke.points.filter(function (_p, idx) { return idx % 2 === 0; });
          scheduleDraw();
        }
      } else if (d.mode === "pan") {
        state.tx = d.origTx + (pt.x - d.startSx);
        state.ty = d.origTy + (pt.y - d.startSy);
        scheduleDraw();
      } else if (d.mode === "pin") {
        if (Math.hypot(pt.x - d.startSx, pt.y - d.startSy) > 4) d.moved = true;
        if (d.moved) {
          var nm = screenToNorm(pt.x, pt.y);
          d.pin.x = r4(clampPinCoord(nm.x));
          d.pin.y = r4(clampPinCoord(nm.y));
          d.skipSnap = !!ev.altKey;
          d.snapPreview = resolveTokenSnap(state.map, d.pin, d.pin.x, d.pin.y, { isKp: state.isKp, skipSnap: d.skipSnap });
          scheduleDraw();
        }
      } else if (d.mode === "pin_locked") {
        if (Math.hypot(pt.x - d.startSx, pt.y - d.startSy) > 6) {
          d.moved = true;
          if (!d.warned) { d.warned = true; state.onLockedDragAttempt(d.pin); }
        }
      } else if (d.mode === "pin_tap") {
        if (Math.hypot(pt.x - d.startSx, pt.y - d.startSy) > 6) {
          d.moved = true;
          state.drag = { mode: "pan", startSx: d.startSx, startSy: d.startSy, origTx: state.tx, origTy: state.ty };
        }
      } else if (d.mode === "fog_reveal_rect" || d.mode === "fog_hide_rect") {
        var rnm = screenToNorm(pt.x, pt.y);
        d.x1 = clamp01(rnm.x);
        d.y1 = clamp01(rnm.y);
        scheduleDraw();
      } else if (d.mode === "fog_reveal_brush" || d.mode === "fog_hide_brush") {
        var bnm = screenToNorm(pt.x, pt.y);
        var nx = clamp01(bnm.x), ny = clamp01(bnm.y);
        var last = d.op.pts[d.op.pts.length - 1];
        if (!last || Math.hypot(nx - last[0], ny - last[1]) >= 0.008) {
          d.op.pts.push([nx, ny]);
          state.fogDirty = true;
          scheduleDraw();
        }
      }
    }

    function onUp(ev) {
      if (!state.drag) return;
      var d = state.drag;
      state.drag = null;
      canvas.style.cursor = (state.tool === "doodle" || (state.isKp && state.tool !== "select")) ? "crosshair" : "grab";
      if (d.mode === "doodle") {
        if (d.stroke && d.stroke.points.length >= 2) {
          d.stroke.at = Date.now();
          state.onDoodle({ points: d.stroke.points.slice(), color: d.stroke.color, by: d.stroke.by });
        }
      } else if (d.mode === "pin") {
        if (d.moved) {
          var skip = !!(d.skipSnap || (ev && ev.altKey));
          var snapped = resolveTokenSnap(state.map, d.pin, d.pin.x, d.pin.y, { isKp: state.isKp, skipSnap: skip });
          d.pin.x = snapped.x;
          d.pin.y = snapped.y;
          d.pin.zoneId = snapped.zoneId || "";
          d.pin.zoneName = snapped.zoneName || "";
          state.onPinMove(d.pin, { skipSnap: skip });
          if (state.isKp) state.onMapMutate("move_pin");
        } else {
          state.onPinActivate(d.pin);
        }
      } else if (d.mode === "pin_locked" && !d.moved) {
        state.onPinActivate(d.pin);
      } else if (d.mode === "pin_tap" && !d.moved) {
        state.onPinActivate(d.pin);
      } else if (d.mode === "fog_reveal_rect" || d.mode === "fog_hide_rect") {
        var x = Math.min(d.x0, d.x1), y = Math.min(d.y0, d.y1);
        var w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
        if (w > 0.006 && h > 0.006 && state.map) {
          state.map.fog = state.map.fog || { enabled: true, ops: [] };
          state.map.fog.enabled = true;
          state.map.fog.ops.push({ mode: d.mode === "fog_hide_rect" ? "hide" : "reveal", shape: "rect", x: r4(x), y: r4(y), w: r4(w), h: r4(h) });
          state.fogDirty = true;
          state.onMapMutate("fog");
        }
      } else if (d.mode === "fog_reveal_brush" || d.mode === "fog_hide_brush") {
        state.onMapMutate("fog");
      }
      scheduleDraw();
    }

    function onWheel(ev) {
      if (!state.map) return;
      ev.preventDefault();
      var pt = pointerPos(ev);
      var factor = ev.deltaY < 0 ? 1.15 : (1 / 1.15);
      zoomBy(factor, pt.x, pt.y);
    }

    function hitOverlay(nx, ny) {
      if (!state.map || !Array.isArray(state.map.overlays)) return null;
      var ovs = state.map.overlays;
      for (var i = ovs.length - 1; i >= 0; i--) {
        var ov = ovs[i];
        if (!ov || !ov.imgId) continue;
        if (!ov.revealed && !state.isKp) continue;
        if (nx >= ov.x && nx <= ov.x + ov.w && ny >= ov.y && ny <= ov.y + ov.h) return ov;
      }
      return null;
    }

    function triggerDrillAt(sx, sy) {
      if (!state.map) return;
      if (state.isKp && state.tool !== "select") return;
      var hit = hitPin(sx, sy);
      if (hit) {
        state.onPinDblClick(hit);
        return;
      }
      var nm = screenToNorm(sx, sy);
      if (nm.inBounds) {
        var nx = clamp01(nm.x), ny = clamp01(nm.y);
        state.onCanvasDblClick(nx, ny, hitOverlay(nx, ny));
      }
    }

    function onDblClick(ev) {
      if (!state.map) return;
      if (ev.button === 2) return;
      var pt = pointerPos(ev);
      triggerDrillAt(pt.x, pt.y);
    }

    function onContextMenu(ev) {
      if (!state.isKp || !state.map) return;
      ev.preventDefault();
      var pt = pointerPos(ev);
      var nm = screenToNorm(pt.x, pt.y);
      if (nm.inBounds) {
        var nx = clamp01(nm.x), ny = clamp01(nm.y);
        addPing(nx, ny, "🎯 守密人指点");
        state.onPing(nx, ny);
      }
    }

    function addPing(nx, ny, label) {
      state.pings.push({ x: clamp01(nx), y: clamp01(ny), label: label || "", startedAt: Date.now(), duration: 2400 });
      scheduleDraw();
    }

    var pinch = null;
    var lastTouchTap = { ts: 0, x: 0, y: 0 };

    function touchPair(ev) {
      var rect = canvas.getBoundingClientRect();
      var t0 = ev.touches[0], t1 = ev.touches[1];
      var x0 = t0.clientX - rect.left, y0 = t0.clientY - rect.top;
      var x1 = t1.clientX - rect.left, y1 = t1.clientY - rect.top;
      return {
        cx: (x0 + x1) / 2,
        cy: (y0 + y1) / 2,
        dist: Math.max(10, Math.hypot(x1 - x0, y1 - y0))
      };
    }

    canvas.addEventListener("mousedown", onDown);
    canvas.addEventListener("dblclick", onDblClick);
    canvas.addEventListener("mouseleave", function () {
      if (state.hoverPinId) {
        state.hoverPinId = null;
        state.onHoverPin(null);
        scheduleDraw();
      }
    });
    root.addEventListener("mousemove", onMove);
    root.addEventListener("mouseup", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("contextmenu", onContextMenu);
    canvas.addEventListener("touchstart", function (e) {
      if (!state.map) return;
      if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        state.drag = null;
        lastTouchTap.ts = 0;
        var p = touchPair(e);
        pinch = { dist: p.dist, cx: p.cx, cy: p.cy, scale: state.scale, tx: state.tx, ty: state.ty };
        return;
      }
      if (e.touches.length === 1) {
        pinch = null;
        var pt = pointerPos(e);
        var now = Date.now();
        if (now - lastTouchTap.ts < 360 && Math.hypot(pt.x - lastTouchTap.x, pt.y - lastTouchTap.y) < 28) {
          lastTouchTap.ts = 0;
          state.drag = null;
          if (e.cancelable) e.preventDefault();
          triggerDrillAt(pt.x, pt.y);
          return;
        }
        lastTouchTap = { ts: now, x: pt.x, y: pt.y };
        onDown(e);
      }
    }, { passive: false });
    canvas.addEventListener("touchmove", function (e) {
      if (!state.map) return;
      if (e.touches.length === 2 && pinch) {
        if (e.cancelable) e.preventDefault();
        var p = touchPair(e);
        var nextScale = Math.max(0.15, Math.min(6, pinch.scale * (p.dist / pinch.dist)));
        var ratio = nextScale / pinch.scale;
        state.scale = nextScale;
        state.tx = p.cx - (pinch.cx - pinch.tx) * ratio;
        state.ty = p.cy - (pinch.cy - pinch.ty) * ratio;
        scheduleDraw();
        return;
      }
      if (e.touches.length === 1 && !pinch) onMove(e);
    }, { passive: false });
    canvas.addEventListener("touchend", function (e) {
      if (e.touches.length < 2) pinch = null;
      if (e.touches.length === 0) onUp();
    });
    canvas.addEventListener("touchcancel", function () { pinch = null; onUp(); });
    root.addEventListener("resize", scheduleDraw);

    return {
      setMap: function (map, resetFit) {
        var prevId = state.map ? state.map.imgId : "";
        state.map = map || null;
        if (!map || map.imgId !== prevId || resetFit) {
          state.fittedFor = "";
          if (state.selectedPinId && (!map || !(map.pins || []).some(function (p) { return p.id === state.selectedPinId; }))) {
            state.selectedPinId = null;
          }
        }
        state.fogDirty = true;
        loadImgIfNeeded();
        if (map && state.img && state.fittedFor !== map.imgId) {
          state.fittedFor = map.imgId;
          fitView();
        }
        scheduleDraw();
      },
      setIsKp: function (v) { state.isKp = !!v; state.fogDirty = true; scheduleDraw(); },
      setShowSnapZones: function (v) { state.showSnapZones = !!v; scheduleDraw(); },
      setTool: function (t) {
        state.tool = t || "select";
        canvas.style.cursor = (state.tool === "doodle" || (state.isKp && state.tool !== "select")) ? "crosshair" : "grab";
      },
      setDoodleStyle: function (color, by) {
        if (color) state.doodleColor = color;
        if (by != null) state.doodleBy = String(by || "").slice(0, 20);
      },
      addDoodle: addDoodle,
      clearDoodles: clearDoodles,
      flashZone: flashZone,
      setBrushSize: function (r) { state.brushSize = Math.max(0.02, Math.min(0.2, +r || 0.055)); },
      selectPin: function (id) { state.selectedPinId = id || null; scheduleDraw(); },
      getSelectedPinId: function () { return state.selectedPinId; },
      getPinScreenPos: function (pinId) {
        if (!pinId || !state.map || !Array.isArray(state.map.pins)) return null;
        var pins = state.map.pins;
        for (var i = 0; i < pins.length; i++) {
          if (pins[i] && pins[i].id === pinId) {
            var pt = normToScreen(pins[i].x, pins[i].y);
            var sz = cssSize();
            return { x: pt.x, y: pt.y, stageW: sz.w, stageH: sz.h };
          }
        }
        return null;
      },
      markFogDirty: function () { state.fogDirty = true; scheduleDraw(); },
      fit: fitView,
      resize: function () { ensureCanvasSize(); fitView(); scheduleDraw(); },
      zoomIn: function () { zoomBy(1.25); },
      zoomOut: function () { zoomBy(1 / 1.25); },
      ping: addPing,
      redraw: scheduleDraw
    };
  }

  function isNpcPublicInScenario(sc, n) {
    if (!n || !Array.isArray(n.appear)) return false;
    var locs = (sc && Array.isArray(sc.locations)) ? sc.locations : [];
    for (var i = 0; i < n.appear.length; i++) {
      var a = n.appear[i];
      if (!a || !a.visible) continue;
      for (var j = 0; j < locs.length; j++) {
        if (locs[j] && locs[j].id === a.loc && locs[j].revealed) return true;
      }
    }
    return false;
  }

  function findById(arr, id) {
    if (!Array.isArray(arr) || !id) return null;
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].id === id) return arr[i];
    }
    return null;
  }

  function npcTagText(n) {
    if (!n || !n.hrole) return "";
    return "（" + n.hrole + "）";
  }

  function resolveNpcCascadeLocId(sc, n, edgeCtxLocId, fallbackCtxLocId) {
    var locs = (sc && Array.isArray(sc.locations)) ? sc.locations : [];
    if (edgeCtxLocId && findById(locs, edgeCtxLocId)) return edgeCtxLocId;
    var ap = (n && Array.isArray(n.appear)) ? n.appear : [];
    for (var i = 0; i < ap.length; i++) {
      var rl = ap[i] ? findById(locs, ap[i].loc) : null;
      if (rl && rl.revealed) return rl.id;
    }
    for (var j = 0; j < ap.length; j++) {
      var al = ap[j] ? findById(locs, ap[j].loc) : null;
      if (al) return al.id;
    }
    if (fallbackCtxLocId && findById(locs, fallbackCtxLocId)) return fallbackCtxLocId;
    return null;
  }

  function itemPublicRefs(sc, t, id) {
    sc = sc || {};
    var out = [];
    function pushPub(arr, ctxLocId) {
      if (!Array.isArray(arr)) return;
      for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        if (r && r.id && r.pub !== false && (r.t === "l" || r.t === "c" || r.t === "n")) {
          out.push({ t: r.t, id: r.id, ctxLocId: ctxLocId || null });
        }
      }
    }
    if (t === "l") {
      var l = findById(sc.locations, id);
      if (!l) return out;
      pushPub(l.refs, l.id);
      if (l.map && Array.isArray(l.map.pins)) {
        for (var p = 0; p < l.map.pins.length; p++) {
          var pin = l.map.pins[p];
          if (!pin || pin.hidden) continue;
          pushPub(pin.refs, l.id);
        }
      }
      return out;
    }
    if (t === "c") {
      var c = findById(sc.clues, id);
      if (c) pushPub(c.refs, null);
      return out;
    }
    if (t === "n") {
      var n = findById(sc.npcs, id);
      if (n) pushPub(n.refs, null);
      return out;
    }
    return out;
  }

  function collectRefCascade(sc, seedRefs, opts) {
    sc = sc || {};
    opts = opts || {};
    var exclude = opts.excludeKeys || {};
    var visited = {};
    var result = [];
    var queue = Array.isArray(seedRefs) ? seedRefs.slice() : [];

    while (queue.length) {
      var item = queue.shift();
      if (!item || !item.id || (item.t !== "l" && item.t !== "c" && item.t !== "n")) continue;
      var key = item.t + ":" + item.id;
      if (visited[key] || exclude[key]) continue;
      visited[key] = true;

      var ctxLoc = item.ctxLocId || opts.ctxLocId || null;

      if (item.t === "l") {
        var l = findById(sc.locations, item.id);
        if (!l || l.revealed) continue;
        result.push({ t: "l", id: l.id, kind: "地点", name: l.name || "无名地点", note: item.note || "" });
        var lRefs = itemPublicRefs(sc, "l", l.id);
        for (var li = 0; li < lRefs.length; li++) queue.push(lRefs[li]);
      } else if (item.t === "c") {
        var c = findById(sc.clues, item.id);
        if (!c || c.revealed) continue;
        result.push({ t: "c", id: c.id, kind: "线索", name: c.title || "无名线索", note: item.note || "" });
        var cRefs = itemPublicRefs(sc, "c", c.id);
        for (var ci = 0; ci < cRefs.length; ci++) queue.push(cRefs[ci]);
      } else if (item.t === "n") {
        var n = findById(sc.npcs, item.id);
        if (!n || isNpcPublicInScenario(sc, n)) continue;
        var locId = resolveNpcCascadeLocId(sc, n, item.ctxLocId || null, opts.ctxLocId || null);
        var locObj = locId ? findById(sc.locations, locId) : null;
        if (locObj && !locObj.revealed && !visited["l:" + locObj.id] && !exclude["l:" + locObj.id]) {
          visited["l:" + locObj.id] = true;
          result.push({ t: "l", id: locObj.id, kind: "地点", name: locObj.name || "无名地点", note: "（为让 NPC 露面）" });
          var nlRefs = itemPublicRefs(sc, "l", locObj.id);
          for (var nli = 0; nli < nlRefs.length; nli++) queue.push(nlRefs[nli]);
        }
        result.push({
          t: "n",
          id: n.id,
          kind: "NPC",
          name: (n.name || "无名 NPC") + npcTagText(n),
          locId: locObj ? locObj.id : null,
          locName: locObj ? (locObj.name || "无名地点") : "",
          needsLoc: !locObj,
          note: locObj ? ("（将在「" + (locObj.name || "无名地点") + "」公开露面）") : "（尚未分配地点，需先在 NPC 名册分配地点）"
        });
        var nRefs = itemPublicRefs(sc, "n", n.id);
        for (var ni = 0; ni < nRefs.length; ni++) {
          queue.push({ t: nRefs[ni].t, id: nRefs[ni].id, ctxLocId: locObj ? locObj.id : ctxLoc });
        }
      }
    }
    return result;
  }

  /* Pure publish-formula planner:
     Strictly reveals ONLY items listed in formula.items (zero cascade outside the formula).
     For NPCs, only uses locations that are already revealed OR explicitly included in formula.items. */
  function planPubFormula(sc, formula) {
    sc = sc || {};
    var items = (formula && Array.isArray(formula.items)) ? formula.items : [];
    var formulaLocSet = {};
    var formulaLocOrder = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it && it.t === "l" && it.id && !formulaLocSet[it.id]) {
        if (findById(sc.locations, it.id)) {
          formulaLocSet[it.id] = true;
          formulaLocOrder.push(it.id);
        }
      }
    }
    function isEligibleLoc(lid) {
      if (!lid) return false;
      var loc = findById(sc.locations, lid);
      return !!(loc && (loc.revealed || formulaLocSet[lid]));
    }

    var locsToReveal = [];
    var cluesToReveal = [];
    var npcsToReveal = [];
    var skippedNpcs = [];
    var alreadyPublicCount = 0;
    var seenLoc = {}, seenClue = {}, seenNpc = {};

    for (var j = 0; j < items.length; j++) {
      var row = items[j];
      if (!row || !row.id) continue;
      if (row.t === "l") {
        if (seenLoc[row.id]) continue;
        seenLoc[row.id] = true;
        var l = findById(sc.locations, row.id);
        if (!l) continue;
        if (!l.revealed) locsToReveal.push({ id: l.id, name: l.name || "无名地点" });
        else alreadyPublicCount += 1;
      } else if (row.t === "c") {
        if (seenClue[row.id]) continue;
        seenClue[row.id] = true;
        var c = findById(sc.clues, row.id);
        if (!c) continue;
        if (!c.revealed) cluesToReveal.push({ id: c.id, name: c.title || "无名线索" });
        else alreadyPublicCount += 1;
      } else if (row.t === "n") {
        if (seenNpc[row.id]) continue;
        seenNpc[row.id] = true;
        var n = findById(sc.npcs, row.id);
        if (!n) continue;
        var alreadyPub = isNpcPublicInScenario(sc, n);
        var chosenLocId = null;
        if (row.locId && isEligibleLoc(row.locId)) {
          chosenLocId = row.locId;
        } else {
          var ap = Array.isArray(n.appear) ? n.appear : [];
          for (var a1 = 0; a1 < ap.length; a1++) {
            if (ap[a1] && isEligibleLoc(ap[a1].loc)) { chosenLocId = ap[a1].loc; break; }
          }
          if (!chosenLocId && formulaLocOrder.length) chosenLocId = formulaLocOrder[0];
        }
        if (chosenLocId) {
          var alreadyVisThere = (Array.isArray(n.appear) ? n.appear : []).some(function (a) {
            return a && a.loc === chosenLocId && a.visible;
          });
          var targetLoc = findById(sc.locations, chosenLocId);
          var targetLocAlreadyRev = !!(targetLoc && targetLoc.revealed);
          if (alreadyPub && (!row.locId || (alreadyVisThere && targetLocAlreadyRev))) {
            alreadyPublicCount += 1;
          } else {
            npcsToReveal.push({ id: n.id, name: (n.name || "无名 NPC") + npcTagText(n), locId: chosenLocId, locName: (targetLoc && targetLoc.name) || "" });
          }
        } else if (alreadyPub) {
          alreadyPublicCount += 1;
        } else {
          skippedNpcs.push({ id: n.id, name: (n.name || "无名 NPC") + npcTagText(n), reason: "unlisted_location" });
        }
      }
    }

    return {
      locsToReveal: locsToReveal,
      cluesToReveal: cluesToReveal,
      npcsToReveal: npcsToReveal,
      skippedNpcs: skippedNpcs,
      alreadyPublicCount: alreadyPublicCount
    };
  }

  function applyFormulaLinks(sc, formula) {
    sc = sc || {};
    var links = (formula && Array.isArray(formula.links)) ? formula.links : [];
    var changed = 0;
    function getEntity(t, id) {
      if (t === "l") return findById(sc.locations, id);
      if (t === "c") return findById(sc.clues, id);
      if (t === "n") return findById(sc.npcs, id);
      return null;
    }
    function upsert(fromT, fromId, toT, toId, isPub) {
      if (!fromT || !fromId || !toT || !toId) return;
      if (fromT === toT && fromId === toId) return;
      var src = getEntity(fromT, fromId);
      var dst = getEntity(toT, toId);
      if (!src || !dst) return;
      src.refs = Array.isArray(src.refs) ? src.refs : [];
      var hit = null;
      for (var i = 0; i < src.refs.length; i++) {
        if (src.refs[i] && src.refs[i].t === toT && src.refs[i].id === toId) { hit = src.refs[i]; break; }
      }
      if (!hit) {
        src.refs.push({ t: toT, id: toId, pub: !!isPub });
        changed += 1;
      } else if ((hit.pub !== false) !== !!isPub) {
        hit.pub = !!isPub;
        changed += 1;
      }
    }
    for (var i = 0; i < links.length; i++) {
      var lk = links[i];
      if (!lk) continue;
      var isPub = (lk.pub !== false);
      upsert(lk.fromT, lk.fromId, lk.toT, lk.toId, isPub);
      if (lk.bidir) upsert(lk.toT, lk.toId, lk.fromT, lk.fromId, isPub);
    }
    return changed;
  }

  /* Pure scenario prep health audit (KP-only) */
  function auditScenarioHealth(sc) {
    sc = sc || {};
    var locs = Array.isArray(sc.locations) ? sc.locations : [];
    var clues = Array.isArray(sc.clues) ? sc.clues : [];
    var npcs = Array.isArray(sc.npcs) ? sc.npcs : [];
    var formulas = Array.isArray(sc.pubFormulas) ? sc.pubFormulas : [];
    var issues = [];

    function exists(t, id) {
      if (t === "l") return !!findById(locs, id);
      if (t === "c") return !!findById(clues, id);
      if (t === "n") return !!findById(npcs, id);
      return false;
    }
    function targetIsPub(t, id) {
      if (t === "l") { var l = findById(locs, id); return !!(l && l.revealed); }
      if (t === "c") { var c = findById(clues, id); return !!(c && c.revealed); }
      if (t === "n") { var n = findById(npcs, id); return !!(n && isNpcPublicInScenario(sc, n)); }
      return false;
    }
    function targetName(t, id) {
      if (t === "l") { var l = findById(locs, id); return "地点「" + ((l && l.name) || id) + "」"; }
      if (t === "c") { var c = findById(clues, id); return "线索《" + ((c && c.title) || id) + "》"; }
      if (t === "n") { var n = findById(npcs, id); return "NPC「" + ((n && n.name) || id) + "」"; }
      return String(id || "");
    }
    function checkRefs(srcT, srcId, srcLabel, srcPub, refs) {
      if (!Array.isArray(refs)) return;
      for (var i = 0; i < refs.length; i++) {
        var r = refs[i];
        if (!r || !r.id) continue;
        if (!exists(r.t, r.id)) {
          issues.push({
            level: "err", code: "dangling_ref", srcT: srcT, srcId: srcId,
            msg: srcLabel + " 挂接了一条已删除的失效引用（" + r.t + ":" + r.id + "）"
          });
        } else if (srcPub && r.pub !== false && !targetIsPub(r.t, r.id)) {
          issues.push({
            level: "warn", code: "unpub_ref_target", srcT: srcT, srcId: srcId,
            msg: srcLabel + " 已公开，其公开引用指向的 " + targetName(r.t, r.id) + " 尚未公开（PL 暂不可见）"
          });
        }
      }
    }

    for (var i = 0; i < npcs.length; i++) {
      var n = npcs[i];
      if (!n) continue;
      if (!Array.isArray(n.appear) || !n.appear.length) {
        issues.push({
          level: "warn", code: "npc_no_loc", srcT: "n", srcId: n.id,
          msg: "NPC「" + (n.name || "无名 NPC") + "」尚未分配出场地点，公开时无法直接对玩家露面"
        });
      }
      checkRefs("n", n.id, "NPC「" + (n.name || "无名 NPC") + "」", isNpcPublicInScenario(sc, n), n.refs);
    }
    for (var j = 0; j < locs.length; j++) {
      var l = locs[j];
      if (!l) continue;
      var lLbl = "地点「" + (l.name || "无名地点") + "」";
      checkRefs("l", l.id, lLbl, !!l.revealed, l.refs);
      if (l.map && Array.isArray(l.map.pins)) {
        for (var p = 0; p < l.map.pins.length; p++) {
          var pin = l.map.pins[p];
          if (!pin) continue;
          if ((pin.kind === "loc" || pin.kind === "clue" || pin.kind === "npc") && pin.refId) {
            var pt = pin.kind === "loc" ? "l" : pin.kind === "clue" ? "c" : "n";
            if (!exists(pt, pin.refId)) {
              issues.push({
                level: "err", code: "dangling_pin", srcT: "map", srcId: l.id,
                msg: lLbl + " 的地图上存在指向已删除条目的图钉「" + (pin.label || pin.kind) + "」"
              });
            }
          }
          checkRefs("map", l.id, lLbl + " 地图图钉「" + (pin.label || pin.kind) + "」", !!(l.revealed && !pin.hidden), pin.refs);
        }
      }
    }
    for (var k = 0; k < clues.length; k++) {
      var c = clues[k];
      if (!c) continue;
      checkRefs("c", c.id, "线索《" + (c.title || "无名线索") + "》", !!c.revealed, c.refs);
    }
    for (var f = 0; f < formulas.length; f++) {
      var fm = formulas[f];
      if (!fm) continue;
      var fmItems = Array.isArray(fm.items) ? fm.items : [];
      for (var fi = 0; fi < fmItems.length; fi++) {
        var it = fmItems[fi];
        if (it && it.id && !exists(it.t, it.id)) {
          issues.push({
            level: "err", code: "dangling_formula_item", srcT: "pf", srcId: fm.id,
            msg: "公开公式「" + (fm.name || "未命名公式") + "」包含已删除条目"
          });
        }
      }
      var plan = planPubFormula(sc, fm);
      for (var sn = 0; sn < plan.skippedNpcs.length; sn++) {
        issues.push({
          level: "warn", code: "formula_npc_noloc", srcT: "pf", srcId: fm.id,
          msg: "公开公式「" + (fm.name || "未命名公式") + "」中的 NPC「" + plan.skippedNpcs[sn].name + "」缺少已公开或公式内的出场地点"
        });
      }
    }

    return {
      ok: issues.length === 0,
      summary: {
        locations: locs.length,
        clues: clues.length,
        npcs: npcs.length,
        formulas: formulas.length,
        errors: issues.filter(function (x) { return x.level === "err"; }).length,
        warnings: issues.filter(function (x) { return x.level === "warn"; }).length
      },
      issues: issues
    };
  }

  /* Resolve same-floor sibling locations (e.g. 1F / 2F / B1) or multi-floor children for 1-click floor switcher */
  function resolveSiblingFloors(curLoc, locations, isKp) {
    var locs = Array.isArray(locations) ? locations : [];
    if (!curLoc) return { mode: "none", floors: [] };
    function accessible(l) {
      if (!l) return false;
      if (isKp) return !!(l.map && l.map.imgId) || curLoc.parent != null;
      return !!(l.map && l.map.imgId);
    }
    var parentId = curLoc.parent || null;
    if (parentId) {
      var sibs = locs.filter(function (l) {
        return l && (l.parent || null) === parentId && (l.id === curLoc.id || accessible(l));
      });
      if (sibs.length >= 2) return { mode: "siblings", floors: sibs };
    } else {
      var rootMapped = locs.filter(function (l) {
        return l && !(l.parent) && !!(l.map && l.map.imgId);
      });
      if (rootMapped.length >= 2 && curLoc.map && curLoc.map.imgId) {
        return { mode: "siblings", floors: rootMapped };
      }
    }
    var kids = locs.filter(function (l) {
      return l && (l.parent || null) === curLoc.id && !!(l.map && l.map.imgId);
    });
    if (kids.length >= 2) return { mode: "children", floors: kids };
    return { mode: "none", floors: [] };
  }

  /* Pure Scenario Template Export / Reset (strips all investigators, logs, reveal states & PC pins) */
  function resetScenarioForTemplate(rawScenario) {
    var sc = rawScenario ? JSON.parse(JSON.stringify(rawScenario)) : {};
    sc.title = String(sc.title || "");
    sc.scenes = Array.isArray(sc.scenes) ? sc.scenes : [];
    sc.activeMapLocId = null;
    sc.locations = (Array.isArray(sc.locations) ? sc.locations : []).map(function (l) {
      if (!l) return l;
      l.revealed = false;
      l.visibleTo = [];
      l.pubAt = 0;
      if (l.map && typeof l.map === "object") {
        if (l.map.fog && typeof l.map.fog === "object") {
          l.map.fog.ops = [];
        }
        if (Array.isArray(l.map.overlays)) {
          l.map.overlays.forEach(function (o) { if (o) o.revealed = false; });
        }
        if (Array.isArray(l.map.pins)) {
          // Strip player investigator tokens (belong to a specific table's PCs), keep all scenario pins
          l.map.pins = l.map.pins.filter(function (p) { return p && p.kind !== "pc"; });
        }
      }
      return l;
    });
    sc.clues = (Array.isArray(sc.clues) ? sc.clues : []).map(function (c) {
      if (!c) return c;
      c.revealed = false;
      c.visibleTo = [];
      c.pubAt = 0;
      return c;
    });
    sc.npcs = (Array.isArray(sc.npcs) ? sc.npcs : []).map(function (n) {
      if (!n) return n;
      n.hpub = false;
      if (Array.isArray(n.appear)) {
        n.appear.forEach(function (a) { if (a) a.visible = false; });
      }
      return n;
    });
    sc.pubFormulas = Array.isArray(sc.pubFormulas) ? sc.pubFormulas : [];
    return sc;
  }

  function buildScenarioTemplate(rawScenario, getImg) {
    var cleanSc = resetScenarioForTemplate(rawScenario);
    var imgs = {};
    if (typeof getImg === "function") {
      var grab = function (id) {
        if (!id || imgs[id]) return;
        var d = getImg(id);
        if (d) imgs[id] = d;
      };
      (cleanSc.locations || []).forEach(function (l) {
        if (!l) return;
        (l.imgs || []).forEach(function (m) { if (m && m.id) grab(m.id); });
        if (l.map && l.map.imgId) grab(l.map.imgId);
        if (l.map && Array.isArray(l.map.overlays)) l.map.overlays.forEach(function (o) { if (o && o.imgId) grab(o.imgId); });
      });
      (cleanSc.clues || []).forEach(function (c) {
        if (c && Array.isArray(c.imgs)) c.imgs.forEach(function (m) { if (m && m.id) grab(m.id); });
      });
      (cleanSc.npcs || []).forEach(function (n) {
        if (n && n.avatar) grab(n.avatar);
        if (n && Array.isArray(n.imgs)) n.imgs.forEach(function (m) { if (m && m.id) grab(m.id); });
      });
    }
    return {
      __type: "coc-scenario-template",
      __ver: 1,
      exportedAt: new Date().toISOString(),
      scenario: cleanSc,
      imgs: imgs
    };
  }

  var api = {
    PROP_PRESETS: PROP_PRESETS,
    COMBAT_FACTIONS: COMBAT_FACTIONS,
    getFactionInfo: getFactionInfo,
    avatarInitials: avatarInitials,
    avatarColor: avatarColor,
    canDragPin: canDragPin,
    canToggleLockPin: canToggleLockPin,
    nextOffMapPos: nextOffMapPos,
    ensurePcPinsInTray: ensurePcPinsInTray,
    removePcPins: removePcPins,
    normalizePin: normalizePin,
    normalizeSnapZone: normalizeSnapZone,
    normalizeMap: normalizeMap,
    redactMap: redactMap,
    mapSig: mapSig,
    resolveTokenSnap: resolveTokenSnap,
    reconcileMapTokens: reconcileMapTokens,
    collectAllTokensDirectory: collectAllTokensDirectory,
    groupTokensByLocation: groupTokensByLocation,
    findCoLocatedPins: findCoLocatedPins,
    togglePropState: togglePropState,
    resolveDrillTarget: resolveDrillTarget,
    resolveSiblingFloors: resolveSiblingFloors,
    itemPublicRefs: itemPublicRefs,
    collectRefCascade: collectRefCascade,
    planPubFormula: planPubFormula,
    applyFormulaLinks: applyFormulaLinks,
    auditScenarioHealth: auditScenarioHealth,
    resetScenarioForTemplate: resetScenarioForTemplate,
    buildScenarioTemplate: buildScenarioTemplate,
    createBoard: createBoard
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.COC_MAP = api;
})(typeof window !== "undefined" ? window : globalThis);
