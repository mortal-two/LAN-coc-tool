/* ============================================================
   OB 观战总览 · 公开战报导出 · 窄屏子切页模块
   依赖 window.__COC_RT（由 console-app.js 初始化）
   ============================================================ */
(function (rt) {
  if (!rt) return;
  var $ = rt.$, esc = rt.esc, app = rt.app;

  /* OB / PL 公开战报导出：严格只含公开日志（includePriv: false + 过滤 priv），零泄密风险 */
  app.exportPublicReplay = function (fmt) {
    if (!window.COC_REPLAY) return;
    var st = rt.state || {}, cur = rt.CUR;
    var pubLogs = (st.log || []).filter(function (e) { return e && !e.priv; });
    var title = ((st.scenario && st.scenario.title) || (cur && cur.name) || "跑团战报") + "（公开版）";
    if (fmt === "md") {
      var md = window.COC_REPLAY.buildMarkdown({
        title: title, logs: pubLogs, includePriv: false, vtLabel: rt.vtLabel, isSpeech: rt.isSpeech, investigators: rt.roster()
      });
      rt.download("coc-public-replay-" + rt.stamp() + ".md", md);
      rt.flashChip("已导出公开 Markdown 战报（不含 KP 机密）");
      return;
    }
    var html = window.COC_REPLAY.buildHtml({
      title: title, logs: pubLogs, includePriv: false, includeImgs: true,
      vtLabel: rt.vtLabel, isSpeech: rt.isSpeech, getImg: rt.imgGet, investigators: rt.roster()
    });
    rt.download("coc-public-replay-" + rt.stamp() + ".html", html);
    rt.flashChip("已导出公开 HTML 战报（不含 KP 机密）");
  };

  /* 窄屏/手机端「技能检定 ↔ 跑团对话」吸顶子切页 */
  var DICE_MOBILE_PANE = "dice";
  app.setDiceMobilePane = function (pane) {
    DICE_MOBILE_PANE = (pane === "talk") ? "talk" : "dice";
    if (DICE_MOBILE_PANE === "talk" && rt.clearUnread) rt.clearUnread("talk");
    var grid = $("diceGrid");
    if (grid) {
      grid.classList.toggle("m-pane-dice", DICE_MOBILE_PANE === "dice");
      grid.classList.toggle("m-pane-talk", DICE_MOBILE_PANE === "talk");
    }
    var td = $("mTabDice"), tt = $("mTabTalk");
    if (td) td.classList.toggle("on", DICE_MOBILE_PANE === "dice");
    if (tt) tt.classList.toggle("on", DICE_MOBILE_PANE === "talk");
  };

  /* OB 观察者专属：观战总览 + 自由跟焦 */
  app.obFocusInv = function (id) {
    if (!id) return;
    rt.state.active = id;
    rt.renderSanPanel();
    rt.renderChars();
    rt.updateActiveChip();
    renderObWatch();
    rt.flashChip("👁 观战跟焦：" + rt.nameOf(id));
  };

  function renderObSanFocusBar() {
    var bar = $("obSanFocusBar");
    if (!bar || rt.MODE !== "ob") return;
    var list = rt.roster();
    if (!list.length) { bar.innerHTML = '<span class="dim">暂无在场调查员</span>'; return; }
    bar.innerHTML = '<span class="dim" style="font-size:12px">切换观察对象：</span>' + list.map(function (inv) {
      var on = inv.id === rt.state.active ? " on" : "";
      return '<span class="chip' + on + '" style="cursor:pointer" onclick="app.obFocusInv(\'' + inv.id + '\')">' + rt.invLabel(inv) + '</span>';
    }).join("");
  }

  function renderObWatch() {
    if (rt.MODE !== "ob") return;
    var talkBox = $("obTalk"), poolBox = $("obPool"), rosterBox = $("obRosterCards"), mapBox = $("obMapPreview"), meta = $("obWatchMeta");
    var list = rt.roster();
    var net = rt.NET;
    if (meta) {
      meta.textContent = (net.online ? ("🟢 房间：" + (net.room || "已连") + " · ") : "⚪ 未联机 · ") + "在场 " + list.length + " 名调查员";
    }
    if (talkBox) {
      var pt = $("playTalk");
      talkBox.innerHTML = pt ? pt.innerHTML : '<span class="dim">暂无公开跑团对话</span>';
      rt.bindRefControls(talkBox, function () {}, null);
      rt.bindImgs(talkBox);
      talkBox.scrollTop = talkBox.scrollHeight;
    }
    if (poolBox) {
      var rp = $("recentPool");
      poolBox.innerHTML = rp ? rp.innerHTML : '<span class="dim">暂无骰池记录</span>';
    }
    if (rosterBox) {
      if (!list.length) {
        rosterBox.innerHTML = '<div class="empty">当前还没有在场调查员。加入房间后会自动同步守密人下发的公开调查员状态。</div>';
      } else {
        rosterBox.innerHTML = list.map(function (inv) {
          var dv = rt.derived(inv);
          var hp = (inv.hp && inv.hp.cur) || 0, san = (inv.san && inv.san.cur) || 0, mp = (inv.mp && inv.mp.cur) || 0, luck = (inv.luck && inv.luck.cur) || 0;
          var hpPct = dv.hpMax ? Math.min(100, Math.round(hp * 100 / dv.hpMax)) : 0;
          var sanPct = Math.min(100, Math.round(san * 100 / 99));
          var mpPct = dv.mpMax ? Math.min(100, Math.round(mp * 100 / dv.mpMax)) : 0;
          var luckPct = Math.min(100, Math.round(luck * 100 / 99));
          var st = inv.status || {};
          var tags = [];
          if (st.dead) tags.push('<span class="badge hot">💀 死亡</span>');
          if (st.seriousWound) tags.push('<span class="badge hot">🩸 重伤</span>');
          if (st.tempInsane) tags.push('<span class="badge cool">🌀 临时疯狂</span>');
          if (st.indInsane) tags.push('<span class="badge cool">🌀 长期疯狂</span>');
          var isCur = inv.id === rt.state.active;
          var obAv = rt.avatarHtml ? rt.avatarHtml(inv.avatar, rt.invPlain(inv), "pc", { size: 34, dead: !!st.dead }) : "";
          return '<div class="ob-inv-card' + (isCur ? " on" : "") + '" onclick="app.obFocusInv(\'' + inv.id + '\')" title="点击切换观察焦点（联动 SAN·状态 与 调查员页）">' +
            '<div class="row" style="align-items:center;gap:8px;flex-wrap:wrap">' +
              obAv +
              '<b style="color:var(--gold2)">' + rt.invLabel(inv) + '</b>' +
              (inv.occupation ? '<span class="dim" style="font-size:12px">' + esc(inv.occupation) + '</span>' : '') +
              tags.join("") +
              '<div class="spacer"></div>' +
              (isCur ? '<span class="tag" style="border-color:var(--gold);color:var(--gold2)">👁 当前跟焦</span>' : '<span class="dim" style="font-size:11px">点此跟焦</span>') +
            '</div>' +
            '<div class="ob-inv-bars">' +
              '<div>HP <b>' + hp + '/' + dv.hpMax + '</b><div class="ob-bar-track"><div class="ob-bar-fill" style="width:' + hpPct + '%;background:#c9564a"></div></div></div>' +
              '<div>SAN <b>' + san + '</b><div class="ob-bar-track"><div class="ob-bar-fill" style="width:' + sanPct + '%;background:#8b6bc6"></div></div></div>' +
              '<div>MP <b>' + mp + '/' + dv.mpMax + '</b><div class="ob-bar-track"><div class="ob-bar-fill" style="width:' + mpPct + '%;background:#4a89c9"></div></div></div>' +
              '<div>幸运 <b>' + luck + '</b><div class="ob-bar-track"><div class="ob-bar-fill" style="width:' + luckPct + '%;background:#c8a24b"></div></div></div>' +
            '</div>' +
          '</div>';
        }).join("");
        if (rt.bindImgs) rt.bindImgs(rosterBox);
      }
    }
    if (mapBox) {
      var sc = (rt.state && rt.state.scenario) || {};
      var mapFind = rt.map && rt.map.mapFindLoc ? rt.map.mapFindLoc : function () { return null; };
      var mapVis = rt.map && rt.map.mapVisibleLocations ? rt.map.mapVisibleLocations : function () { return []; };
      var loc = sc.activeMapLocId ? mapFind(sc.activeMapLocId) : (mapVis().filter(function (l) { return l.map && l.map.imgId; })[0] || null);
      if (!loc || !loc.map || !loc.map.imgId) {
        mapBox.innerHTML = '<div class="empty">守密人尚未投放互动地图</div>';
      } else {
        var dataUrl = rt.imgGet(loc.map.imgId);
        if (!dataUrl && net.online) rt.requestImgs([loc.map.imgId]);
        mapBox.innerHTML =
          '<div class="row" style="align-items:center;margin-bottom:8px;gap:8px">' +
            '<b style="color:var(--gold2)">🗺 ' + esc(loc.name || "场景地图") + '</b>' +
            '<span class="dim" style="font-size:12px">标记 ' + ((loc.map.pins || []).length) + ' 个</span>' +
            '<div class="spacer"></div>' +
            '<button class="sm" onclick="app.openLocMap(\'' + loc.id + '\')">进入全屏互动地图 ▸</button>' +
          '</div>' +
          (dataUrl ? '<img class="ob-map-thumb" src="' + dataUrl + '" alt="地图预览" onclick="app.openLocMap(\'' + loc.id + '\')">'
                   : '<div class="dim" style="padding:18px;text-align:center">正在加载地图底图… 点右上角进入互动地图</div>');
      }
    }
    renderObSanFocusBar();
  }

  rt.ob = {
    renderObWatch: renderObWatch,
    renderObSanFocusBar: renderObSanFocusBar,
    initMobilePane: function () { app.setDiceMobilePane(DICE_MOBILE_PANE); }
  };
})(window.__COC_RT);
