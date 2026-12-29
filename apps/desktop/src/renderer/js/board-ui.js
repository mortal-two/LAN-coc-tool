/* ============================================================
   📌 侦探红线推理白板（无限画布 · 全员实时协作）
   - 无最大板面篇幅限制（任意坐标平移 + 滚轮缩放 + 一键适应全图）
   - 支持从本团已公开线索 / 地点 / NPC / 调查员一键生成档案卡，或贴便利贴 / 时间节点
   - 支持拉红/金/蓝/绿物理下垂毛线并标注关系文字
   - KP / PL 实时协作同步（经 /event type="board"），OB 只读观战
   ============================================================ */
(function (root) {
  "use strict";

  var CARD_W = 216;
  var CARD_H_EST = 112;
  var LINK_COLORS = [
    { id: "red",   hex: "#e35454", label: "🔴 红线（嫌疑/核心）" },
    { id: "gold",  hex: "#f2cf74", label: "🟡 金线（线索关联）" },
    { id: "blue",  hex: "#6cb8ff", label: "🔵 蓝线（时间/证词）" },
    { id: "green", hex: "#6fe3b0", label: "🟢 绿线（同盟/不在场）" }
  ];
  var NOTE_COLORS = [
    { id: "amber", label: "米黄", cls: "nc-amber" },
    { id: "crimson", label: "暗红", cls: "nc-crimson" },
    { id: "indigo", label: "靛蓝", cls: "nc-indigo" },
    { id: "jade", label: "青绿", cls: "nc-jade" }
  ];

  function normalizeBoard(raw) {
    var src = (raw && typeof raw === "object") ? raw : {};
    var cards = Array.isArray(src.cards) ? src.cards.filter(function (c) { return c && c.id; }).map(function (c) {
      return {
        id: String(c.id),
        kind: /^(clue|loc|npc|pc|note|time)$/.test(c.kind) ? c.kind : "note",
        refId: c.refId ? String(c.refId) : "",
        title: String(c.title || "").slice(0, 80),
        text: String(c.text || "").slice(0, 400),
        imgId: c.imgId ? String(c.imgId) : "",
        color: String(c.color || "amber"),
        x: isFinite(Number(c.x)) ? Math.round(Number(c.x)) : 0,
        y: isFinite(Number(c.y)) ? Math.round(Number(c.y)) : 0,
        by: c.by ? String(c.by) : ""
      };
    }) : [];
    var cardIds = {};
    cards.forEach(function (c) { cardIds[c.id] = 1; });
    var links = Array.isArray(src.links) ? src.links.filter(function (l) {
      return l && l.id && l.from && l.to && l.from !== l.to && cardIds[l.from] && cardIds[l.to];
    }).map(function (l) {
      return {
        id: String(l.id),
        from: String(l.from),
        to: String(l.to),
        label: String(l.label || "").slice(0, 40),
        color: String(l.color || "#e35454")
      };
    }) : [];
    return { cards: cards, links: links };
  }

  function applyBoardOp(rawBoard, op) {
    var b = normalizeBoard(rawBoard);
    if (!op || typeof op !== "object") return b;
    var act = op.act || "";
    if (act === "replace") {
      return normalizeBoard(op.board);
    }
    if (act === "clear") {
      return { cards: [], links: [] };
    }
    if (act === "upsert_card" && op.card && op.card.id) {
      var nc = normalizeBoard({ cards: [op.card], links: [] }).cards[0];
      if (!nc) return b;
      var idx = -1;
      for (var i = 0; i < b.cards.length; i++) { if (b.cards[i].id === nc.id) { idx = i; break; } }
      if (idx >= 0) b.cards[idx] = nc;
      else b.cards.push(nc);
      return b;
    }
    if (act === "move_card" && op.id) {
      for (var j = 0; j < b.cards.length; j++) {
        if (b.cards[j].id === op.id) {
          if (isFinite(Number(op.x))) b.cards[j].x = Math.round(Number(op.x));
          if (isFinite(Number(op.y))) b.cards[j].y = Math.round(Number(op.y));
          break;
        }
      }
      return b;
    }
    if (act === "del_card" && op.id) {
      b.cards = b.cards.filter(function (c) { return c.id !== op.id; });
      b.links = b.links.filter(function (l) { return l.from !== op.id && l.to !== op.id; });
      return b;
    }
    if (act === "upsert_link" && op.link && op.link.id && op.link.from && op.link.to && op.link.from !== op.link.to) {
      var hasA = b.cards.some(function (c) { return c.id === op.link.from; });
      var hasB = b.cards.some(function (c) { return c.id === op.link.to; });
      if (!hasA || !hasB) return b;
      var nl = {
        id: String(op.link.id),
        from: String(op.link.from),
        to: String(op.link.to),
        label: String(op.link.label || "").slice(0, 40),
        color: String(op.link.color || "#e35454")
      };
      var li = -1;
      for (var k = 0; k < b.links.length; k++) { if (b.links[k].id === nl.id) { li = k; break; } }
      if (li >= 0) b.links[li] = nl;
      else b.links.push(nl);
      return b;
    }
    if (act === "del_link" && op.id) {
      b.links = b.links.filter(function (l) { return l.id !== op.id; });
      return b;
    }
    return b;
  }

  function stringPath(a, b) {
    // Anchor at the pushpin near the top-center of each card
    var ax = (Number(a.x) || 0) + CARD_W / 2;
    var ay = (Number(a.y) || 0) + 12;
    var bx = (Number(b.x) || 0) + CARD_W / 2;
    var by = (Number(b.y) || 0) + 12;
    var dx = bx - ax, dy = by - ay;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var sag = Math.min(110, Math.max(18, dist * 0.16));
    var cx = (ax + bx) / 2;
    var cy = (ay + by) / 2 + sag;
    // True quadratic midpoint at t = 0.5
    var mx = 0.25 * ax + 0.5 * cx + 0.25 * bx;
    var my = 0.25 * ay + 0.5 * cy + 0.25 * by;
    return {
      d: "M " + Math.round(ax) + " " + Math.round(ay) + " Q " + Math.round(cx) + " " + Math.round(cy) + " " + Math.round(bx) + " " + Math.round(by),
      ax: ax, ay: ay, bx: bx, by: by, mx: mx, my: my
    };
  }

  function computeFitView(cards, viewW, viewH) {
    var w = Math.max(200, Number(viewW) || 720);
    var h = Math.max(180, Number(viewH) || 460);
    if (!Array.isArray(cards) || !cards.length) {
      return { x: Math.round(w / 2), y: Math.round(h / 2), zoom: 1 };
    }
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    cards.forEach(function (c) {
      var x = Number(c.x) || 0, y = Number(c.y) || 0;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x + CARD_W > maxX) maxX = x + CARD_W;
      if (y + CARD_H_EST > maxY) maxY = y + CARD_H_EST;
    });
    var spanW = Math.max(260, (maxX - minX) + 120);
    var spanH = Math.max(180, (maxY - minY) + 120);
    var zoom = Math.max(0.25, Math.min(1.25, Math.min(w / spanW, h / spanH)));
    var midX = (minX + maxX) / 2;
    var midY = (minY + maxY) / 2;
    return {
      x: Math.round(w / 2 - midX * zoom),
      y: Math.round(h / 2 - midY * zoom),
      zoom: Math.round(zoom * 1000) / 1000
    };
  }

  function boardSig(raw) {
    var b = normalizeBoard(raw);
    return b.cards.map(function (c) {
      return [c.id, c.x, c.y, c.title, c.text.length, c.color, c.imgId].join(":");
    }).join("|") + "#" + b.links.map(function (l) {
      return [l.id, l.from, l.to, l.label, l.color].join(":");
    }).join("|");
  }

  var pureApi = {
    LINK_COLORS: LINK_COLORS,
    NOTE_COLORS: NOTE_COLORS,
    normalizeBoard: normalizeBoard,
    applyBoardOp: applyBoardOp,
    stringPath: stringPath,
    computeFitView: computeFitView,
    boardSig: boardSig
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = pureApi;
    return;
  }
  root.COC_BOARD = pureApi;

  /* ============================================================
     Browser Runtime Controller (binds to window.__COC_RT)
     ============================================================ */
  function attachRuntime(rt) {
    if (!rt) return;
    var $ = rt.$, esc = rt.esc, app = rt.app, ui = rt.ui;

    var BOARD_UI_KEY = rt.ls("board_ui_v1");
    var BOARD_UI = { float: true, x: 0, y: 0, w: 760, h: 520, dw: 0, defW: 760, defH: 520 };
    var MAXIMIZED = false;
    var VIEW = { x: 360, y: 220, zoom: 1 };
    var LINK_MODE = false;
    var LINK_FROM = "";
    var LINK_COLOR = "#e35454";
    var MOUSE_WORLD = { x: 0, y: 0 };
    var PAN_DRAG = null;
    var CARD_DRAG = null;
    var BOUND_STAGE = false;

    function getBoard() {
      if (!rt.state) return { cards: [], links: [] };
      if (!rt.state.board || !Array.isArray(rt.state.board.cards)) {
        rt.state.board = { cards: [], links: [] };
      }
      return rt.state.board;
    }

    function sendBoardOp(op) {
      if (!rt.canAct()) return;
      rt.state.board = applyBoardOp(getBoard(), op);
      rt.save();
      renderBoard();
      if (rt.NET.online) {
        rt.netPost("/event", {
          room: rt.NET.room,
          from: rt.NET.id,
          type: "board",
          payload: op
        }).catch(function () {});
        if (rt.NET.role === "kp") rt.NET.dirty = true;
      }
    }

    function handleBoardEvent(op) {
      if (!op || !rt.state) return;
      rt.state.board = applyBoardOp(getBoard(), op);
      rt.save();
      renderBoard();
      var d = $("boardDrawer");
      if ((!d || !d.classList.contains("open")) && rt.bumpUnread) {
        rt.bumpUnread("board", 1);
      }
      if (rt.NET.online && rt.NET.role === "kp") rt.NET.dirty = true;
    }

    function screenToWorld(clientX, clientY) {
      var vp = $("boardViewport");
      if (!vp) return { x: 0, y: 0 };
      var rect = vp.getBoundingClientRect();
      return {
        x: (clientX - rect.left - VIEW.x) / VIEW.zoom,
        y: (clientY - rect.top - VIEW.y) / VIEW.zoom
      };
    }

    function applyCamera() {
      var vp = $("boardViewport"), layer = $("boardWorld");
      if (layer) {
        layer.style.transform = "translate(" + VIEW.x + "px," + VIEW.y + "px) scale(" + VIEW.zoom + ")";
      }
      if (vp) {
        var step = Math.max(12, Math.round(32 * VIEW.zoom));
        vp.style.backgroundSize = step + "px " + step + "px";
        vp.style.backgroundPosition = Math.round(VIEW.x) + "px " + Math.round(VIEW.y) + "px";
      }
      var zlbl = $("boardZoomLbl");
      if (zlbl) zlbl.textContent = Math.round(VIEW.zoom * 100) + "%";
    }

    function renderLinksOnly() {
      var svg = $("boardSvg");
      if (!svg) return;
      var b = getBoard();
      var byId = {};
      b.cards.forEach(function (c) { byId[c.id] = c; });
      var html = b.links.map(function (l) {
        var a = byId[l.from], c = byId[l.to];
        if (!a || !c) return "";
        var p = stringPath(a, c);
        var col = esc(l.color || "#e35454");
        var lbl = l.label
          ? '<g class="bd-link-tag" data-link-edit="' + esc(l.id) + '" transform="translate(' + Math.round(p.mx) + ',' + Math.round(p.my) + ')">' +
              '<rect x="' + (-Math.max(28, l.label.length * 7 + 12)) + '" y="-11" width="' + (Math.max(56, l.label.length * 14 + 24)) + '" height="22" rx="11" fill="#171322" stroke="' + col + '" stroke-width="1.5"></rect>' +
              '<text text-anchor="middle" dominant-baseline="central" fill="#f7ebd4" font-size="11.5" font-weight="600">' + esc(l.label) + '</text>' +
            '</g>'
          : '<circle class="bd-link-tag" data-link-edit="' + esc(l.id) + '" cx="' + Math.round(p.mx) + '" cy="' + Math.round(p.my) + '" r="6" fill="#171322" stroke="' + col + '" stroke-width="1.6"><title>点击标注关系或删除连线</title></circle>';
        return '<g class="bd-link-g">' +
          '<path d="' + p.d + '" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="5" stroke-linecap="round"></path>' +
          '<path class="bd-link-hit" data-link-edit="' + esc(l.id) + '" d="' + p.d + '" fill="none" stroke="' + col + '" stroke-width="2.6" stroke-linecap="round"></path>' +
          '<circle cx="' + Math.round(p.ax) + '" cy="' + Math.round(p.ay) + '" r="4.5" fill="' + col + '"></circle>' +
          '<circle cx="' + Math.round(p.bx) + '" cy="' + Math.round(p.by) + '" r="4.5" fill="' + col + '"></circle>' +
          lbl +
        '</g>';
      }).join("");

      if (LINK_MODE && LINK_FROM && byId[LINK_FROM]) {
        var preview = stringPath(byId[LINK_FROM], { x: MOUSE_WORLD.x - CARD_W / 2, y: MOUSE_WORLD.y - 12 });
        html += '<path d="' + preview.d + '" fill="none" stroke="' + esc(LINK_COLOR) + '" stroke-width="2.4" stroke-dasharray="6 4" opacity="0.88"></path>';
      }
      svg.innerHTML = html;

      svg.querySelectorAll("[data-link-edit]").forEach(function (el) {
        el.onclick = function (ev) {
          ev.stopPropagation();
          if (!rt.canAct()) return;
          editLinkDialog(el.getAttribute("data-link-edit"));
        };
      });
    }

    function editLinkDialog(linkId) {
      var b = getBoard();
      var lk = b.links.filter(function (x) { return x.id === linkId; })[0];
      if (!lk) return;
      ui.choose("编辑这条线索连线" + (lk.label ? ("：「" + lk.label + "」") : ""), {
        title: "🧵 线索连线", icon: "🧵",
        choices: [
          { label: "取消", value: null, cls: "ghost" },
          { label: "🗑 删除连线", value: "del", cls: "danger" },
          { label: "✎ 修改关系标注", value: "label", cls: "", primary: true }
        ]
      }).then(function (ch) {
        if (ch === "del") {
          sendBoardOp({ act: "del_link", id: lk.id });
        } else if (ch === "label") {
          ui.input("输入连线上的关系说明（可留空）", {
            title: "关系标注", icon: "🧵", value: lk.label || "", placeholder: "例如：真凶？ / 不在场证明 / 时间矛盾"
          }).then(function (txt) {
            if (txt == null) return;
            sendBoardOp({ act: "upsert_link", link: Object.assign({}, lk, { label: txt.trim() }) });
          });
        }
      });
    }

    function renderBoard() {
      var b = getBoard();
      var st = $("boardState");
      if (st) st.textContent = b.cards.length + " 卡片 · " + b.links.length + " 连线" + (rt.canAct() ? "" : " · 只读");
      var lnBtn = $("boardLinkModeBtn");
      if (lnBtn) {
        lnBtn.classList.toggle("on", LINK_MODE);
        lnBtn.textContent = LINK_MODE ? (LINK_FROM ? "🧵 选终点卡片…" : "🧵 拉线中（点取消）") : "🧵 拉红线";
      }
      var host = $("boardCards");
      if (!host) return;
      var canEdit = rt.canAct();
      var kindTag = { clue: "🔎 线索", loc: "📍 地点", npc: "👤 NPC", pc: "🕵️ 调查员", note: "📝 便签", time: "⏰ 时间线" };

      host.innerHTML = b.cards.map(function (c) {
        var linking = LINK_MODE && LINK_FROM === c.id;
        var avHtml = "";
        if ((c.kind === "pc" || c.kind === "npc") && rt.avatarHtml) {
          avHtml = rt.avatarHtml(c.imgId || "", c.title || "角色", c.kind, { size: 32 });
        } else if (c.imgId) {
          avHtml = '<img class="bd-thumb" data-imgsrc="' + esc(c.imgId) + '" alt="" onclick="event.stopPropagation();app.viewAvatarFull(\'' + esc(c.imgId) + '\',\'' + esc(c.title || "") + '\')">';
        }
        var jmpBtn = "";
        if (c.refId && (c.kind === "clue" || c.kind === "loc" || c.kind === "npc")) {
          var t = c.kind === "clue" ? "c" : (c.kind === "loc" ? "l" : "n");
          var ctxName = rt.isKpSide() ? "scn" : "exp";
          jmpBtn = '<button type="button" class="bd-mini" onclick="event.stopPropagation();app.jmp(\'' + ctxName + '\',\'' + t + '\',\'' + esc(c.refId) + '\')" title="跳转到对应条目">▸</button>';
        }
        return '<div class="bd-card nc-' + esc(c.color || "amber") + (linking ? " linking" : "") + '" data-cid="' + esc(c.id) + '" style="left:' + c.x + 'px;top:' + c.y + 'px">' +
          '<div class="bd-pin" title="按住拖动卡片"></div>' +
          '<div class="bd-head">' +
            '<span class="bd-kind">' + (kindTag[c.kind] || "📝") + '</span>' +
            '<div class="spacer"></div>' +
            jmpBtn +
            (canEdit ? '<button type="button" class="bd-mini" data-bd-link="' + esc(c.id) + '" title="从这张卡片拉一条红线">🧵</button>' : '') +
            (canEdit ? '<button type="button" class="bd-mini" data-bd-edit="' + esc(c.id) + '" title="编辑文字">✎</button>' : '') +
            (canEdit ? '<button type="button" class="bd-mini danger" data-bd-del="' + esc(c.id) + '" title="移出推理墙">×</button>' : '') +
          '</div>' +
          '<div class="bd-title-row">' + avHtml + '<b class="bd-title">' + esc(c.title || "未命名") + '</b></div>' +
          (c.text ? '<div class="bd-text">' + esc(c.text) + '</div>' : '') +
        '</div>';
      }).join("");

      if (rt.bindImgs) rt.bindImgs(host);

      host.querySelectorAll(".bd-card").forEach(function (el) {
        var cid = el.getAttribute("data-cid");
        el.onmousedown = function (ev) {
          if (ev.target.closest("button") || ev.target.closest("img")) return;
          ev.stopPropagation();
          if (LINK_MODE && canEdit) {
            completeOrStartLink(cid);
            return;
          }
          if (!canEdit) return;
          var card = getBoard().cards.filter(function (x) { return x.id === cid; })[0];
          if (!card) return;
          var w0 = screenToWorld(ev.clientX, ev.clientY);
          CARD_DRAG = { id: cid, el: el, startX: card.x, startY: card.y, offX: w0.x - card.x, offY: w0.y - card.y, moved: false };
          el.classList.add("dragging");
        };
        el.ondblclick = function (ev) {
          if (!canEdit || ev.target.closest("button")) return;
          ev.stopPropagation();
          editCardDialog(cid);
        };
      });
      host.querySelectorAll("[data-bd-link]").forEach(function (b) {
        b.onclick = function (ev) {
          ev.stopPropagation();
          if (!canEdit) return;
          LINK_MODE = true;
          completeOrStartLink(b.getAttribute("data-bd-link"));
        };
      });
      host.querySelectorAll("[data-bd-edit]").forEach(function (b) {
        b.onclick = function (ev) {
          ev.stopPropagation();
          if (!canEdit) return;
          editCardDialog(b.getAttribute("data-bd-edit"));
        };
      });
      host.querySelectorAll("[data-bd-del]").forEach(function (b) {
        b.onclick = function (ev) {
          ev.stopPropagation();
          if (!canEdit) return;
          sendBoardOp({ act: "del_card", id: b.getAttribute("data-bd-del") });
        };
      });

      renderLinksOnly();
      applyCamera();
    }

    function completeOrStartLink(cid) {
      if (!LINK_FROM) {
        LINK_FROM = cid;
        renderBoard();
        rt.flashChip("🧵 已选起点，再点另一张卡片即可拉线连接（点空白或 Esc 取消）");
        return;
      }
      if (LINK_FROM === cid) {
        LINK_FROM = "";
        renderBoard();
        return;
      }
      var fromId = LINK_FROM, toId = cid;
      LINK_FROM = "";
      LINK_MODE = false;
      renderBoard();
      ui.input("给这条红线加个关系标注（可直接点确定留空）", {
        title: "🧵 建立线索连线", icon: "🧵", ok: "连接", value: "", placeholder: "如：真凶？ / 目击证人 / 藏匿地点"
      }).then(function (lbl) {
        if (lbl == null) return;
        sendBoardOp({
          act: "upsert_link",
          link: { id: "lk_" + rt.uid(), from: fromId, to: toId, label: lbl.trim(), color: LINK_COLOR }
        });
      });
    }

    function editCardDialog(cid) {
      var card = getBoard().cards.filter(function (x) { return x.id === cid; })[0];
      if (!card) return;
      ui.input("编辑卡片正文内容（第一行为标题，换行后为详细推理）", {
        title: "✎ 编辑推理卡片", icon: "📌", ok: "保存",
        value: card.title + (card.text ? ("\n" + card.text) : ""),
        placeholder: "第一行写标题，换行写推理笔记"
      }).then(function (val) {
        if (val == null) return;
        var lines = String(val).split(/\r?\n/);
        var nextTitle = (lines[0] || "").trim() || card.title || "便利贴";
        var nextText = lines.slice(1).join("\n").trim();
        sendBoardOp({ act: "upsert_card", card: Object.assign({}, card, { title: nextTitle, text: nextText }) });
      });
    }

    function bindStageInteractions() {
      if (BOUND_STAGE) return;
      var vp = $("boardViewport");
      if (!vp) return;
      BOUND_STAGE = true;
      var spaceDown = false;
      var touchState = null;

      vp.addEventListener("contextmenu", function (ev) {
        if (!ev.target.closest("input,textarea")) ev.preventDefault();
      });

      vp.addEventListener("mousedown", function (ev) {
        var forcePan = ev.button === 1 || ev.button === 2 || spaceDown;
        if (!forcePan && (ev.target.closest(".bd-card") || ev.target.closest(".bd-link-tag"))) return;
        if (forcePan) ev.preventDefault();
        if (!forcePan && LINK_MODE && LINK_FROM) {
          LINK_FROM = ""; LINK_MODE = false; renderBoard();
          return;
        }
        PAN_DRAG = { sx: ev.clientX, sy: ev.clientY, vx: VIEW.x, vy: VIEW.y };
        vp.classList.add("panning");
      });

      vp.addEventListener("wheel", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        var rect = vp.getBoundingClientRect();
        var mx = ev.clientX - rect.left;
        var my = ev.clientY - rect.top;
        var factor = ev.deltaY < 0 ? 1.12 : 0.89;
        var nextZoom = Math.max(0.1, Math.min(3.0, VIEW.zoom * factor));
        var wx = (mx - VIEW.x) / VIEW.zoom;
        var wy = (my - VIEW.y) / VIEW.zoom;
        VIEW.zoom = nextZoom;
        VIEW.x = mx - wx * nextZoom;
        VIEW.y = my - wy * nextZoom;
        applyCamera();
      }, { passive: false });

      vp.addEventListener("touchstart", function (ev) {
        if (ev.target.closest(".bd-card") && ev.touches.length === 1) return;
        if (ev.touches.length === 1) {
          touchState = { mode: "pan", sx: ev.touches[0].clientX, sy: ev.touches[0].clientY, vx: VIEW.x, vy: VIEW.y };
        } else if (ev.touches.length === 2) {
          var t0 = ev.touches[0], t1 = ev.touches[1];
          var d = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
          var cx = (t0.clientX + t1.clientX) / 2, cy = (t0.clientY + t1.clientY) / 2;
          var rect = vp.getBoundingClientRect();
          touchState = { mode: "pinch", dist: d, zoom: VIEW.zoom, vx: VIEW.x, vy: VIEW.y, mx: cx - rect.left, my: cy - rect.top };
        }
      }, { passive: true });

      vp.addEventListener("touchmove", function (ev) {
        if (!touchState) return;
        ev.preventDefault();
        if (touchState.mode === "pan" && ev.touches.length === 1) {
          VIEW.x = touchState.vx + (ev.touches[0].clientX - touchState.sx);
          VIEW.y = touchState.vy + (ev.touches[0].clientY - touchState.sy);
          applyCamera();
        } else if (touchState.mode === "pinch" && ev.touches.length === 2) {
          var t0 = ev.touches[0], t1 = ev.touches[1];
          var d = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
          var nextZoom = Math.max(0.1, Math.min(3.0, touchState.zoom * (d / touchState.dist)));
          var wx = (touchState.mx - touchState.vx) / touchState.zoom;
          var wy = (touchState.my - touchState.vy) / touchState.zoom;
          VIEW.zoom = nextZoom;
          VIEW.x = touchState.mx - wx * nextZoom;
          VIEW.y = touchState.my - wy * nextZoom;
          applyCamera();
        }
      }, { passive: false });

      vp.addEventListener("touchend", function () { touchState = null; });

      window.addEventListener("mousemove", function (ev) {
        if (PAN_DRAG) {
          VIEW.x = PAN_DRAG.vx + (ev.clientX - PAN_DRAG.sx);
          VIEW.y = PAN_DRAG.vy + (ev.clientY - PAN_DRAG.sy);
          applyCamera();
          return;
        }
        if (CARD_DRAG) {
          var w = screenToWorld(ev.clientX, ev.clientY);
          var nx = Math.round(w.x - CARD_DRAG.offX);
          var ny = Math.round(w.y - CARD_DRAG.offY);
          if (Math.abs(nx - CARD_DRAG.startX) > 2 || Math.abs(ny - CARD_DRAG.startY) > 2) CARD_DRAG.moved = true;
          CARD_DRAG.el.style.left = nx + "px";
          CARD_DRAG.el.style.top = ny + "px";
          var card = getBoard().cards.filter(function (x) { return x.id === CARD_DRAG.id; })[0];
          if (card) { card.x = nx; card.y = ny; }
          renderLinksOnly();
          return;
        }
        if (LINK_MODE && LINK_FROM) {
          MOUSE_WORLD = screenToWorld(ev.clientX, ev.clientY);
          renderLinksOnly();
        }
      });

      window.addEventListener("mouseup", function () {
        if (PAN_DRAG) {
          PAN_DRAG = null;
          vp.classList.remove("panning");
        }
        if (CARD_DRAG) {
          var dr = CARD_DRAG;
          CARD_DRAG = null;
          dr.el.classList.remove("dragging");
          if (dr.moved) {
            var c = getBoard().cards.filter(function (x) { return x.id === dr.id; })[0];
            if (c) sendBoardOp({ act: "move_card", id: c.id, x: c.x, y: c.y });
          }
        }
      });

      window.addEventListener("keydown", function (ev) {
        if (ev.code === "Space" && !/^(INPUT|TEXTAREA|SELECT)$/.test((ev.target && ev.target.tagName) || "")) {
          var d = $("boardDrawer");
          if (d && d.classList.contains("open")) { spaceDown = true; vp.classList.add("panning"); }
        }
        if (ev.key === "Escape" && (LINK_MODE || LINK_FROM)) {
          LINK_MODE = false; LINK_FROM = ""; renderBoard();
        }
      });
      window.addEventListener("keyup", function (ev) {
        if (ev.code === "Space" && spaceDown) {
          spaceDown = false;
          if (!PAN_DRAG) vp.classList.remove("panning");
        }
      });
    }

    function boardFloatApply() {
      var d = $("boardDrawer");
      if (!d) return;
      d.classList.toggle("maximized", MAXIMIZED);
      if (!MAXIMIZED && rt.pnlApply) {
        rt.pnlApply(d, BOARD_UI);
      } else if (MAXIMIZED) {
        d.style.left = ""; d.style.top = ""; d.style.width = ""; d.style.height = "";
      }
      if (rt.pnlFloatSkin) rt.pnlFloatSkin(!!BOARD_UI.float, $("boardFloatBtn"), $("boardHead"), $("boardX"), "📌 推理墙");
      var mb = $("boardMaxBtn");
      if (mb) mb.textContent = MAXIMIZED ? "❐ 还原" : "⛶ 全屏";
      if (rt.syncCorner) rt.syncCorner();
    }

    function bindBoard() {
      if (rt.bindPanel) rt.bindPanel("boardDrawer", BOARD_UI, function () { return true; }, BOARD_UI_KEY, boardFloatApply);
      bindStageInteractions();
      renderBoard();
    }

    function centerWorldForNewCard() {
      var vp = $("boardViewport");
      var w = vp ? vp.clientWidth : 640;
      var h = vp ? vp.clientHeight : 420;
      var b = getBoard();
      var jitter = (b.cards.length % 7) * 26 - 78;
      return {
        x: Math.round((w / 2 - VIEW.x) / VIEW.zoom - CARD_W / 2 + jitter),
        y: Math.round((h / 2 - VIEW.y) / VIEW.zoom - 50 + (b.cards.length % 5) * 22 - 44)
      };
    }

    app.boardToggle = function (force) {
      var d = $("boardDrawer"); if (!d) return;
      var open = (typeof force === "boolean") ? force : !d.classList.contains("open");
      if (open) {
        if (rt.clearUnread) rt.clearUnread("board");
        boardFloatApply();
        d.classList.add("open");
        bindStageInteractions();
        renderBoard();
        if (getBoard().cards.length) {
          setTimeout(function () { app.boardFit(); }, 30);
        }
      } else {
        d.classList.remove("open");
      }
      if (rt.syncCorner) rt.syncCorner();
    };
    app.boardFloat = function () {
      var d = $("boardDrawer"); if (!d) return;
      MAXIMIZED = false;
      if (rt.pnlSeedFromRect) rt.pnlSeedFromRect(d, BOARD_UI);
      BOARD_UI.float = !BOARD_UI.float;
      if (BOARD_UI.float) d.classList.add("open");
      boardFloatApply();
      if (rt.pnlUiSave) rt.pnlUiSave(BOARD_UI_KEY, BOARD_UI);
    };
    app.boardMax = function () {
      MAXIMIZED = !MAXIMIZED;
      boardFloatApply();
    };
    app.boardGrab = function (e) {
      if (MAXIMIZED) return;
      return rt.pnlGrab ? rt.pnlGrab("boardDrawer", BOARD_UI, rt.pnlOpen("boardDrawer"), BOARD_UI_KEY, e) : undefined;
    };
    app.boardFit = function () {
      var vp = $("boardViewport");
      var res = computeFitView(getBoard().cards, vp ? vp.clientWidth : 700, vp ? vp.clientHeight : 440);
      VIEW.x = res.x; VIEW.y = res.y; VIEW.zoom = res.zoom;
      applyCamera();
    };
    app.boardResetOrigin = function () {
      var vp = $("boardViewport");
      VIEW.x = Math.round((vp ? vp.clientWidth : 700) / 2);
      VIEW.y = Math.round((vp ? vp.clientHeight : 440) / 2);
      VIEW.zoom = 1;
      applyCamera();
    };
    app.boardToggleLinkMode = function () {
      if (!rt.canAct()) return;
      LINK_MODE = !LINK_MODE;
      LINK_FROM = "";
      renderBoard();
    };
    app.boardSetLinkColor = function (hex) {
      LINK_COLOR = hex || "#e35454";
      var sel = $("boardLinkColor");
      if (sel) sel.value = LINK_COLOR;
      renderLinksOnly();
    };
    app.boardAddNote = function (kind) {
      if (!rt.canAct()) return;
      var isTime = kind === "time";
      ui.input(isTime ? "输入时间轴节点（如：22:30 停电发生）" : "输入便利贴内容（第一行为标题，换行可写推理细节）", {
        title: isTime ? "⏰ 新增时间节点" : "📝 新增推理便利贴",
        icon: isTime ? "⏰" : "📝",
        ok: "贴到推理墙",
        placeholder: isTime ? "22:30 书房传来枪声" : "嫌疑人 A 动机\n为什么他当时在地下室？"
      }).then(function (txt) {
        if (!txt || !txt.trim()) return;
        var lines = txt.trim().split(/\r?\n/);
        var pos = centerWorldForNewCard();
        sendBoardOp({
          act: "upsert_card",
          card: {
            id: "bc_" + rt.uid(),
            kind: isTime ? "time" : "note",
            refId: "",
            title: lines[0].trim(),
            text: lines.slice(1).join("\n").trim(),
            imgId: "",
            color: isTime ? "indigo" : "amber",
            x: pos.x,
            y: pos.y,
            by: rt.whoSign ? rt.whoSign() : ""
          }
        });
      });
    };
    app.boardSyncPublic = function () {
      if (!rt.canAct()) return;
      var p = rt.publicProject();
      var b = getBoard();
      var existing = {};
      b.cards.forEach(function (c) { if (c.refId) existing[c.kind + ":" + c.refId] = 1; });

      var additions = [];
      (rt.roster() || []).forEach(function (inv) {
        if (!inv || existing["pc:" + inv.id]) return;
        additions.push({
          kind: "pc", refId: inv.id, title: rt.invPlain(inv),
          text: inv.occupation || "调查员", imgId: inv.avatar || "", color: "jade"
        });
      });
      (p.clues || []).forEach(function (c) {
        if (!c || existing["clue:" + c.id]) return;
        additions.push({
          kind: "clue", refId: c.id, title: c.title || "线索",
          text: String(c.text || "").slice(0, 120),
          imgId: (c.imgs && c.imgs[0] && c.imgs[0].id) || "",
          color: "amber"
        });
      });
      (p.npcs || []).forEach(function (n) {
        if (!n || existing["npc:" + n.id]) return;
        additions.push({
          kind: "npc", refId: n.id, title: (n.name || "NPC") + rt.npcHtag(n),
          text: n.role || "", imgId: n.avatar || "", color: "crimson"
        });
      });
      (p.locations || []).forEach(function (l) {
        if (!l || existing["loc:" + l.id]) return;
        additions.push({
          kind: "loc", refId: l.id, title: l.name || "地点",
          text: String(l.desc || "").slice(0, 100),
          imgId: (l.imgs && l.imgs[0] && l.imgs[0].id) || (l.map && l.map.imgId) || "",
          color: "indigo"
        });
      });

      if (!additions.length) {
        rt.flashChip("本团已公开的线索、地点、NPC 与调查员都已在推理墙上啦");
        return;
      }

      // Lay out newly imported cards neatly in rows to the right of existing cards
      var startX = 40, startY = 40;
      if (b.cards.length) {
        var maxX = -Infinity, minY = Infinity;
        b.cards.forEach(function (c) { if (c.x + CARD_W > maxX) maxX = c.x + CARD_W; if (c.y < minY) minY = c.y; });
        startX = maxX + 60;
        startY = isFinite(minY) ? minY : 40;
      }
      var nextCards = b.cards.slice();
      additions.forEach(function (a, i) {
        var col = i % 4, row = Math.floor(i / 4);
        nextCards.push({
          id: "bc_" + rt.uid(),
          kind: a.kind, refId: a.refId, title: a.title, text: a.text,
          imgId: a.imgId, color: a.color,
          x: Math.round(startX + col * (CARD_W + 34)),
          y: Math.round(startY + row * 155),
          by: rt.whoSign ? rt.whoSign() : ""
        });
      });
      sendBoardOp({ act: "replace", board: { cards: nextCards, links: b.links } });
      setTimeout(function () { app.boardFit(); }, 30);
      rt.flashChip("📌 已导入 " + additions.length + " 张已公开档案卡片到推理墙（不泄露任何未公开机密）");
    };
    app.boardClear = function () {
      if (!rt.canAct()) return;
      ui.ask("清空整面侦探推理墙？（全房同步清空，不会删掉剧本里的线索与角色）", {
        title: "清空推理墙", icon: "🧹", ok: "清空", danger: true
      }).then(function (yes) {
        if (yes) sendBoardOp({ act: "clear" });
      });
    };

    rt.board = {
      bindBoard: bindBoard,
      renderBoard: renderBoard,
      handleBoardEvent: handleBoardEvent,
      ui: BOARD_UI
    };
  }

  if (root.__COC_RT) attachRuntime(root.__COC_RT);
  else root.addEventListener("DOMContentLoaded", function () { if (root.__COC_RT) attachRuntime(root.__COC_RT); });
})(typeof window !== "undefined" ? window : globalThis);
