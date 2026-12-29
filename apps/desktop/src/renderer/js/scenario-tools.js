/* ============================================================
   KP 剧本增强模块：公开公式（一键成组精确公开 + 内部关联）+ 备团一键体检
   依赖 window.__COC_RT（由 console-app.js 初始化）
   ============================================================ */
(function (rt) {
  if (!rt) return;
  var $ = rt.$, esc = rt.esc, uid = rt.uid, app = rt.app, ui = rt.ui;

  var PF_UI = { open: false };

  function pfEnsure() {
    var st = rt.state;
    st.scenario = st.scenario || {};
    if (!Array.isArray(st.scenario.pubFormulas)) st.scenario.pubFormulas = [];
    return st.scenario.pubFormulas;
  }

  function pfFind(fid) {
    return pfEnsure().filter(function (f) { return f && f.id === fid; })[0] || null;
  }

  function pfItemInfo(it) {
    if (!it || !it.id) return { ok: false, kind: "条目", icon: "•", name: "（已删除）", isPub: false };
    var sc = (rt.state && rt.state.scenario) || {};
    if (it.t === "l") {
      var l = rt.findIn(sc.locations || [], it.id);
      return { ok: !!l, kind: "地点", icon: "📍", name: (l && l.name) || "（已删除地点）", isPub: !!(l && l.revealed) };
    }
    if (it.t === "c") {
      var c = rt.findIn(sc.clues || [], it.id);
      return { ok: !!c, kind: "线索", icon: "🔎", name: (c && c.title) || "（已删除线索）", isPub: !!(c && c.revealed) };
    }
    if (it.t === "n") {
      var n = rt.findIn(sc.npcs || [], it.id);
      var st = rt.kpRefTargetStatus("n", it.id);
      return { ok: !!n, kind: "NPC", icon: "👤", name: n ? ((n.name || "无名 NPC") + rt.npcHtag(n)) : "（已删除 NPC）", isPub: !!(n && st.isPub) };
    }
    return { ok: false, kind: "条目", icon: "•", name: "（已删除）", isPub: false };
  }

  function pfPlanFor(f) {
    if (window.COC_MAP && typeof window.COC_MAP.planPubFormula === "function") {
      return window.COC_MAP.planPubFormula((rt.state && rt.state.scenario) || {}, f);
    }
    return { locsToReveal: [], cluesToReveal: [], npcsToReveal: [], skippedNpcs: [], alreadyPublicCount: 0 };
  }

  function pfEligibleLocsForFormula(f) {
    var sc = (rt.state && rt.state.scenario) || {};
    var inFormula = {};
    (f.items || []).forEach(function (it) { if (it && it.t === "l" && it.id) inFormula[it.id] = true; });
    return (sc.locations || []).filter(function (l) { return l && (l.revealed || inFormula[l.id]); }).map(function (l) {
      return { id: l.id, name: l.name || "无名地点", tag: l.revealed ? "已公开" : "本公式内" };
    });
  }

  function renderPubFormulas() {
    var card = $("pubFormulaCard");
    if (!card) return;
    if (!rt.isKpSide()) {
      card.style.display = "none";
      ["talkFormulaBar", "mapFormulaBar"].forEach(function (id) { var el = $(id); if (el) el.style.display = "none"; });
      return;
    }
    card.style.display = "";
    var list = pfEnsure();
    var qbar = $("pfQuickBar");
    var wrap = $("pfEditorWrap");
    var btn = $("pfToggleEditBtn");
    if (btn) btn.textContent = PF_UI.open ? "收起编辑" : ("展开编辑" + (list.length ? " (" + list.length + ")" : ""));
    if (wrap) wrap.style.display = PF_UI.open ? "" : "none";

    if (qbar) {
      if (!list.length) {
        qbar.innerHTML = '<span class="dim" style="font-size:12px">还没有公开公式。点击右上角「+ 新建公式」，把常用的一组地点/线索/NPC 和它们之间的跳转关系打包，跑团时点一次即可全部精确公开（绝不额外公开公式外条目）。</span>';
      } else {
        qbar.innerHTML = '<span class="dim" style="font-size:12px">一键执行：</span>' + list.map(function (f) {
          var plan = pfPlanFor(f);
          var pending = plan.locsToReveal.length + plan.cluesToReveal.length + plan.npcsToReveal.length;
          var total = (f.items || []).length;
          var linksN = (f.links || []).length;
          var allDone = total > 0 && pending === 0 && !plan.skippedNpcs.length;
          var stat = total === 0
            ? "空公式"
            : allDone
              ? ("✓ 已全公开" + (linksN ? " · " + linksN + "关联" : ""))
              : ("待公开 " + pending + "/" + total + (linksN ? " · " + linksN + "关联" : ""));
          var tip = (f.note ? ("备注：" + f.note + "\n") : "") + "点击立即按此公式公开其中未公开项并建立公式内关联（不额外公开其他条目）";
          return '<button type="button" class="pf-run-btn' + (allDone ? " done" : "") + '" title="' + esc(tip) + '" onclick="app.pfRun(\'' + f.id + '\')">' +
            (allDone ? "✓ " : "⚡ ") + esc(f.name || "未命名公式") + ' <span style="opacity:.8;font-size:11px">(' + esc(stat) + ')</span></button>';
        }).join("");
      }
    }

    var inlineHtml = list.length ? ('<span class="dim" style="font-size:11.5px">⚡ 公开公式：</span>' + list.map(function (f) {
      var plan = pfPlanFor(f);
      var pending = plan.locsToReveal.length + plan.cluesToReveal.length + plan.npcsToReveal.length;
      var total = (f.items || []).length;
      var allDone = total > 0 && pending === 0 && !plan.skippedNpcs.length;
      var badge = total === 0 ? "空" : (allDone ? "✓" : (pending + "/" + total));
      var tip = (f.note ? ("备注：" + f.note + "\n") : "") + "点击一键精确公开此公式内未公开项";
      return '<button type="button" class="pf-run-btn' + (allDone ? " done" : "") + '" title="' + esc(tip) + '" onclick="app.pfRun(\'' + f.id + '\')">' +
        (allDone ? "✓ " : "⚡ ") + esc(f.name || "公式") + ' <span style="opacity:.8">(' + badge + ')</span></button>';
    }).join("")) : "";
    ["talkFormulaBar", "mapFormulaBar"].forEach(function (barId) {
      var el = $(barId); if (!el) return;
      if (rt.isKpSide() && list.length) { el.style.display = "flex"; el.innerHTML = inlineHtml; }
      else { el.style.display = "none"; el.innerHTML = ""; }
    });

    var host = $("pfList");
    if (!host || !PF_UI.open) return;
    if (!list.length) {
      host.innerHTML = '<div class="empty">暂无公开公式，点击上方「+ 新建公式」开始配置。</div>';
      return;
    }
    var pick = rt.pickProj(null);
    host.innerHTML = list.map(function (f) {
      var items = Array.isArray(f.items) ? f.items : [];
      var links = Array.isArray(f.links) ? f.links : [];
      var plan = pfPlanFor(f);
      var pending = plan.locsToReveal.length + plan.cluesToReveal.length + plan.npcsToReveal.length;
      var eligibleLocs = pfEligibleLocsForFormula(f);
      var isOpen = f.open !== false;

      var itemsHtml = items.length ? items.map(function (it, idx) {
        var info = pfItemInfo(it);
        var npcLocSel = "";
        if (it.t === "n" && info.ok) {
          npcLocSel = '<select title="指定此 NPC 露面地点（仅可选已公开或本公式内地点，绝不额外公开其他地点）" onchange="app.pfSetNpcLoc(\'' + f.id + '\',' + idx + ',this.value)">' +
            '<option value="">露面地点：自动</option>' +
            eligibleLocs.map(function (el) {
              return '<option value="' + el.id + '"' + (it.locId === el.id ? " selected" : "") + '>' + esc(el.name) + ' (' + el.tag + ')</option>';
            }).join("") +
          '</select>';
        }
        return '<span class="pf-item-chip ' + (info.isPub ? "pub" : "unpub") + '">' +
          '<span>' + info.icon + ' ' + esc(info.kind + "：" + info.name) + '</span>' +
          '<span class="dim" style="font-size:11px">' + (info.ok ? (info.isPub ? "已公开" : "未公开") : "已删除") + '</span>' +
          npcLocSel +
          '<button type="button" class="sm ghost" style="padding:0 5px;min-height:20px" title="从公式移除" onclick="app.pfDelItem(\'' + f.id + '\',' + idx + ')">×</button>' +
        '</span>';
      }).join("") : '<span class="dim" style="font-size:12px">还没有添加条目，请在下方选择要打包公开的地点 / 线索 / NPC。</span>';

      var formulaOptHtml = items.map(function (it) {
        var info = pfItemInfo(it);
        if (!info.ok) return "";
        return '<option value="' + it.t + ':' + it.id + '">' + info.icon + ' ' + esc(info.kind + "：" + info.name) + '</option>';
      }).join("");

      var linksHtml = links.length ? links.map(function (lk, idx) {
        var fi = pfItemInfo({ t: lk.fromT, id: lk.fromId });
        var ti = pfItemInfo({ t: lk.toT, id: lk.toId });
        var isPriv = lk.pub === false;
        var arrow = lk.bidir ? " ⇄ " : " → ";
        return '<span class="pf-link-chip' + (isPriv ? " priv" : "") + '">' +
          '<span>' + (isPriv ? "🔒 " : "👁 ") + esc(fi.name) + arrow + esc(ti.name) + '</span>' +
          '<button type="button" class="sm ghost" style="padding:0 5px;min-height:20px" title="切换单向 / 双向关联" onclick="app.pfToggleLinkBidir(\'' + f.id + '\',' + idx + ')">' + (lk.bidir ? "⇄" : "→") + '</button>' +
          '<button type="button" class="sm ghost" style="padding:0 5px;min-height:20px" title="' + (isPriv ? "改为公开给 PL" : "改为仅 KP 可见") + '" onclick="app.pfToggleLinkPub(\'' + f.id + '\',' + idx + ')">' + (isPriv ? "👁" : "🔒") + '</button>' +
          '<button type="button" class="sm ghost" style="padding:0 5px;min-height:20px" title="移除关联" onclick="app.pfDelLink(\'' + f.id + '\',' + idx + ')">×</button>' +
        '</span>';
      }).join("") : '<span class="dim" style="font-size:12px">（未设置公式内关联；可按需添加条目之间的跳转引用）</span>';

      var linkAdderHtml = items.length >= 2
        ? '<div class="pf-link-add">' +
            '<select id="pf_from_' + f.id + '"><option value="">— 起点条目 —</option>' + formulaOptHtml + '</select>' +
            '<select id="pf_dir_' + f.id + '" style="min-width:92px"><option value="one">→ 单向</option><option value="both">⇄ 双向</option></select>' +
            '<select id="pf_to_' + f.id + '"><option value="">— 终点条目 —</option>' + formulaOptHtml + '</select>' +
            '<select id="pf_pub_' + f.id + '" style="min-width:110px"><option value="1">👁 公开给PL</option><option value="0">🔒 仅KP可见</option></select>' +
            '<button type="button" class="sm ghost" onclick="app.pfAddLink(\'' + f.id + '\')">+ 添加关联</button>' +
          '</div>'
        : '<div class="dim" style="font-size:11.5px;margin-top:6px">公式内至少加入 2 个条目后，即可设置它们之间的跳转关联性。</div>';

      var skipWarn = plan.skippedNpcs.length
        ? '<div class="dim" style="font-size:11.5px;color:#f3c37b;margin-top:6px">⚠ 提示：' + plan.skippedNpcs.map(function (x) { return "NPC「" + esc(x.name) + "」"; }).join("、") + ' 当前没有已公开或在本公式内的出场地点；为避免额外公开公式外地点，执行时会跳过它，请把对应地点也加入本公式。</div>'
        : '';

      return '<div class="pf-card" id="pfcard_' + f.id + '">' +
        '<div class="row" style="align-items:center;gap:6px;flex-wrap:wrap">' +
          '<input class="row-name" style="flex:1.4;min-width:160px;min-height:30px;padding:4px 8px" value="' + esc(f.name || "") + '" placeholder="公式名称，如：书房暗格发现" onchange="app.pfField(\'' + f.id + '\',\'name\',this.value)">' +
          '<input style="flex:1.6;min-width:160px;min-height:30px;padding:4px 8px" value="' + esc(f.note || "") + '" placeholder="备注/触发时机（仅KP看，如：侦查成功时）" onchange="app.pfField(\'' + f.id + '\',\'note\',this.value)">' +
          '<button type="button" class="sm" onclick="app.pfRun(\'' + f.id + '\')">⚡ 一键公开' + (pending ? ' (' + pending + ')' : '') + '</button>' +
          '<button type="button" class="sm ghost" onclick="app.pfToggleOpen(\'' + f.id + '\')">' + (isOpen ? "收起" : "展开") + '</button>' +
          '<button type="button" class="sm danger ghost" onclick="app.pfDel(\'' + f.id + '\')">删</button>' +
        '</div>' +
        (isOpen ? (
          '<div class="pf-sec">' +
            '<div class="dim" style="font-size:12px">1. 公式包含的条目（执行时仅公开其中未公开项，绝不额外公开公式外条目）：</div>' +
            '<div class="pf-chip-row">' + itemsHtml + '</div>' +
            '<div class="row" style="margin-top:7px;align-items:center">' +
              '<select style="max-width:340px;min-height:28px;padding:2px 8px;font-size:12px" onchange="app.pfAddItem(\'' + f.id + '\',this.value);this.value=\'\'">' +
                rt.pickOptHtml(pick, '<option value="">+ 添加 地点 / 线索 / NPC 到本公式…</option>') +
              '</select>' +
            '</div>' + skipWarn +
          '</div>' +
          '<div class="pf-sec">' +
            '<div class="dim" style="font-size:12px">2. 条目之间的关联性（执行公式时自动建立/同步以下跳转引用）：</div>' +
            '<div class="pf-chip-row">' + linksHtml + '</div>' +
            linkAdderHtml +
          '</div>'
        ) : '') +
      '</div>';
    }).join("");
  }

  app.pfTogglePanel = function () { if (!rt.isKpSide()) return; PF_UI.open = !PF_UI.open; renderPubFormulas(); };
  app.pfAdd = function () {
    if (!rt.isKpSide()) return;
    var list = pfEnsure();
    var f = { id: "pf_" + uid(), name: "公开公式 " + (list.length + 1), note: "", open: true, items: [], links: [] };
    list.push(f);
    PF_UI.open = true;
    rt.save(); renderPubFormulas();
    rt.focusRowName("pfcard_" + f.id);
  };
  app.pfDel = function (fid) {
    if (!rt.isKpSide()) return;
    var f = pfFind(fid); if (!f) return;
    ui.ask("删除公开公式「" + (f.name || "未命名公式") + "」？", { title: "删除公开公式", icon: "🗑", ok: "删除", danger: true,
      tip: "仅删除这条公式配置，不会影响剧本里已有的地点、线索、NPC 与引用。" }).then(function (yes) {
      if (!yes) return;
      rt.state.scenario.pubFormulas = pfEnsure().filter(function (x) { return x && x.id !== fid; });
      rt.save(); renderPubFormulas();
      rt.flashChip("已删除公开公式");
    });
  };
  app.pfToggleOpen = function (fid) {
    if (!rt.isKpSide()) return;
    var f = pfFind(fid); if (!f) return;
    f.open = (f.open === false);
    rt.save(); renderPubFormulas();
  };
  app.pfField = function (fid, k, v) {
    if (!rt.isKpSide()) return;
    var f = pfFind(fid); if (!f) return;
    f[k] = String(v || "");
    rt.save(); renderPubFormulas();
  };
  app.pfAddItem = function (fid, rawVal) {
    if (!rt.isKpSide() || !rawVal) return;
    var f = pfFind(fid); if (!f) return;
    var p = String(rawVal).split(":");
    var t = p[0], id = p[1];
    if (!/^(l|c|n)$/.test(t) || !id) return;
    f.items = Array.isArray(f.items) ? f.items : [];
    if (f.items.some(function (x) { return x && x.t === t && x.id === id; })) { rt.flashChip("该条目已在公式中"); return; }
    f.items.push(t === "n" ? { t: t, id: id, locId: "" } : { t: t, id: id });
    rt.save(); renderPubFormulas();
  };
  app.pfDelItem = function (fid, idx) {
    if (!rt.isKpSide()) return;
    var f = pfFind(fid); if (!f || !Array.isArray(f.items) || !f.items[idx]) return;
    var rem = f.items.splice(idx, 1)[0];
    if (rem && Array.isArray(f.links)) {
      f.links = f.links.filter(function (lk) {
        if (!lk) return false;
        return !(lk.fromT === rem.t && lk.fromId === rem.id) && !(lk.toT === rem.t && lk.toId === rem.id);
      });
    }
    rt.save(); renderPubFormulas();
  };
  app.pfSetNpcLoc = function (fid, idx, locId) {
    if (!rt.isKpSide()) return;
    var f = pfFind(fid); if (!f || !Array.isArray(f.items) || !f.items[idx]) return;
    f.items[idx].locId = String(locId || "");
    rt.save(); renderPubFormulas();
  };
  app.pfAddLink = function (fid) {
    if (!rt.isKpSide()) return;
    var f = pfFind(fid); if (!f) return;
    var fromVal = ($("pf_from_" + fid) || {}).value || "";
    var toVal = ($("pf_to_" + fid) || {}).value || "";
    var dirVal = ($("pf_dir_" + fid) || {}).value || "one";
    var pubVal = ($("pf_pub_" + fid) || {}).value !== "0";
    if (!fromVal || !toVal) { rt.flashChip("请先选择起点条目和终点条目", true); return; }
    if (fromVal === toVal) { rt.flashChip("起点和终点不能是同一个条目", true); return; }
    var fa = fromVal.split(":"), ta = toVal.split(":");
    f.links = Array.isArray(f.links) ? f.links : [];
    var dup = f.links.some(function (lk) { return lk && lk.fromT === fa[0] && lk.fromId === fa[1] && lk.toT === ta[0] && lk.toId === ta[1]; });
    if (dup) { rt.flashChip("该条关联已在公式中", true); return; }
    f.links.push({ fromT: fa[0], fromId: fa[1], toT: ta[0], toId: ta[1], pub: pubVal, bidir: dirVal === "both" });
    rt.save(); renderPubFormulas();
    rt.flashChip("已添加公式内关联");
  };
  app.pfToggleLinkPub = function (fid, idx) {
    if (!rt.isKpSide()) return;
    var f = pfFind(fid); if (!f || !Array.isArray(f.links) || !f.links[idx]) return;
    f.links[idx].pub = (f.links[idx].pub === false);
    rt.save(); renderPubFormulas();
  };
  app.pfToggleLinkBidir = function (fid, idx) {
    if (!rt.isKpSide()) return;
    var f = pfFind(fid); if (!f || !Array.isArray(f.links) || !f.links[idx]) return;
    f.links[idx].bidir = !f.links[idx].bidir;
    rt.save(); renderPubFormulas();
  };
  app.pfDelLink = function (fid, idx) {
    if (!rt.isKpSide()) return;
    var f = pfFind(fid); if (!f || !Array.isArray(f.links)) return;
    f.links.splice(idx, 1);
    rt.save(); renderPubFormulas();
  };
  app.pfRun = function (fid) {
    if (!rt.isKpSide()) return;
    var f = pfFind(fid); if (!f) return;
    var plan = pfPlanFor(f);
    var revCount = 0;
    plan.locsToReveal.forEach(function (x) { if (rt.revealLocCore(x.id, { silent: true })) revCount += 1; });
    plan.cluesToReveal.forEach(function (x) { if (rt.revealClueCore(x.id, { silent: true })) revCount += 1; });
    plan.npcsToReveal.forEach(function (x) { if (x.locId) { rt.publishNpcAtCore(x.id, x.locId, { silent: true }); revCount += 1; } });
    var linkCount = (window.COC_MAP && typeof window.COC_MAP.applyFormulaLinks === "function")
      ? window.COC_MAP.applyFormulaLinks((rt.state && rt.state.scenario) || {}, f)
      : 0;
    if (revCount || linkCount) { rt.save(); rt.renderAll(); rt.publishNow(); }
    var nm = f.name || "公开公式";
    var warn = plan.skippedNpcs.length ? ("（跳过 " + plan.skippedNpcs.length + " 名无可用地点的 NPC，避免额外公开公式外地点）") : "";
    if (revCount || linkCount) {
      var parts = [];
      if (revCount) parts.push("新公开 " + revCount + " 项");
      if (linkCount) parts.push("建立/同步 " + linkCount + " 条关联");
      rt.flashChip("⚡ 公式「" + nm + "」已执行：" + parts.join("、") + warn);
    } else if (plan.skippedNpcs.length) {
      rt.flashChip("公式「" + nm + "」未公开新条目：" + plan.skippedNpcs.map(function (x) { return x.name; }).join("、") + " 所在地点不在公式内且未公开", true);
    } else {
      rt.flashChip("⚡ 公式「" + nm + "」中的内容与关联均已生效");
    }
  };

  /* ---- 备团一键体检（仅 KP） ---- */
  app.runScenarioHealthCheck = function () {
    if (!rt.isKpSide()) return;
    var box = $("scHealthBox"); if (!box) return;
    var res = (window.COC_MAP && typeof window.COC_MAP.auditScenarioHealth === "function")
      ? window.COC_MAP.auditScenarioHealth((rt.state && rt.state.scenario) || {})
      : { ok: true, summary: { locations: 0, clues: 0, npcs: 0, formulas: 0, errors: 0, warnings: 0 }, issues: [] };
    var s = res.summary;
    var head = '<div class="row" style="align-items:center;gap:8px;flex-wrap:wrap">' +
      '<b>🩺 备团体检报告</b>' +
      '<span class="tag">地点 ' + s.locations + ' · 线索 ' + s.clues + ' · NPC ' + s.npcs + ' · 公式 ' + s.formulas + '</span>' +
      (res.ok
        ? '<span class="badge cool">✓ 全部健康，未发现隐患</span>'
        : '<span class="badge hot">发现 ' + res.issues.length + ' 项（错误 ' + s.errors + ' / 提醒 ' + s.warnings + '）</span>') +
      '<div class="spacer"></div>' +
      '<button type="button" class="sm ghost" onclick="app.runScenarioHealthCheck()">🔄 重检</button>' +
      '<button type="button" class="sm ghost" onclick="app.closeScenarioHealth()">收起 ✕</button>' +
    '</div>';
    var body = res.ok
      ? '<div class="dim" style="margin-top:6px">所有 NPC 均已分配地点，跳转引用、地图图钉与公开公式均无失效项。</div>'
      : res.issues.map(function (it) {
          var icon = it.level === "err" ? "⛔" : "⚠";
          return '<div class="sc-health-item ' + it.level + '">' +
            '<span style="flex:1">' + icon + ' ' + esc(it.msg) + '</span>' +
            '<button type="button" class="sm ghost" onclick="app.jumpHealthIssue(\'' + it.srcT + '\',\'' + esc(it.srcId) + '\')">定位 ▸</button>' +
          '</div>';
        }).join("");
    box.innerHTML = head + body;
    box.style.display = "";
    rt.flashChip(res.ok ? "🩺 备团体检通过：未发现隐患" : ("🩺 备团体检发现 " + res.issues.length + " 项待处理"), !res.ok);
  };
  app.closeScenarioHealth = function () { var box = $("scHealthBox"); if (box) box.style.display = "none"; };
  app.jumpHealthIssue = function (srcT, srcId) {
    if (srcT === "l" || srcT === "c" || srcT === "n") { app.jmp("scn", srcT, srcId); return; }
    if (srcT === "map") { app.openLocMap(srcId); return; }
    if (srcT === "pf") {
      PF_UI.open = true;
      var f = pfFind(srcId);
      if (f) f.open = true;
      renderPubFormulas();
      var el = $("pfcard_" + srcId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.style.boxShadow = "0 0 0 2px var(--gold2)";
        setTimeout(function () { el.style.boxShadow = ""; }, 1200);
      }
    }
  };

  /* ---- 纯剧本模板导出 / 导入（不含玩家卡与跑团日志，自动重置为未公开） ---- */
  app.exportScenarioTemplate = function () {
    if (!rt.isKpSide()) return;
    if (!window.COC_MAP || typeof window.COC_MAP.buildScenarioTemplate !== "function") return;
    var tpl = window.COC_MAP.buildScenarioTemplate((rt.state && rt.state.scenario) || {}, rt.imgGet);
    var safeTitle = (tpl.scenario.title || (rt.CUR && rt.CUR.name) || "未命名剧本").replace(/[\\/:*?"<>|]+/g, "_");
    rt.download("coc-scenario-template-" + safeTitle + "-" + rt.stamp() + ".json", JSON.stringify(tpl, null, 2));
    var sc = tpl.scenario;
    rt.flashChip("📦 已导出纯剧本模板（" + sc.locations.length + " 地点 · " + sc.clues.length + " 线索 · " + sc.npcs.length + " NPC · " + sc.pubFormulas.length + " 公式 · 已重置为未公开）");
  };

  app.importScenarioTemplate = function (ev) {
    var f = ev && ev.target && ev.target.files && ev.target.files[0];
    if (ev && ev.target) ev.target.value = "";
    if (!f || !rt.isKpSide()) return;
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var o = JSON.parse(rd.result);
        var rawSc = (o && o.__type === "coc-scenario-template" && o.scenario)
          ? o.scenario
          : (o && o.__type === "coc-campaign-full" && o.state && o.state.scenario)
            ? o.state.scenario
            : null;
        if (!rawSc || !Array.isArray(rawSc.locations)) {
          ui.tell("这不是有效的纯剧本模板文件（也支持从整团导出文件里仅提取剧本部分）。");
          return;
        }
        var cleanSc = (window.COC_MAP && typeof window.COC_MAP.resetScenarioForTemplate === "function")
          ? window.COC_MAP.resetScenarioForTemplate(rawSc)
          : rawSc;
        var title = cleanSc.title || "导入的剧本模板";
        var msg = "即将导入纯剧本模板《" + title + "》\n" +
          "包含：" + (cleanSc.locations || []).length + " 个地点 · " + (cleanSc.clues || []).length + " 条线索 · " +
          (cleanSc.npcs || []).length + " 名 NPC · " + (cleanSc.pubFormulas || []).length + " 条公开公式\n\n" +
          "全部条目已重置为未公开，且不含任何旧桌玩家卡与跑团日志。请选择载入方式：";
        ui.choose(msg, {
          title: "导入纯剧本模板",
          icon: "📥",
          tip: "推荐「新建空白团本载入」来开新桌；选「覆盖当前团本剧本」会保留当前团本里的玩家卡与日志，仅替换剧本内容。",
          choices: [
            { label: "取消", value: null, cls: "ghost" },
            { label: "覆盖当前团本剧本", value: "replace", cls: "ghost" },
            { label: "✨ 新建空白团本载入", value: "new", cls: "", primary: true }
          ]
        }).then(function (choice) {
          if (choice === "new") {
            var slug = rt.uniqueSlug(title);
            var c = rt.ensureNet({ slug: slug, name: title, updated: Date.now() });
            rt.CAMPAIGNS.unshift(c);
            rt.writeCampaignIndex();
            var fresh = rt.defaultState();
            fresh.scenario = cleanSc;
            rt.setCur(slug);
            rt.state = fresh;
            if (o.imgs && typeof rt.imgImportMap === "function") rt.imgImportMap(o.imgs);
            rt.save(); rt.renderAll(); rt.publishNow();
            rt.flashChip("✨ 已新建团本《" + title + "》并载入纯剧本模板");
          } else if (choice === "replace") {
            rt.state.scenario = cleanSc;
            if (o.imgs && typeof rt.imgImportMap === "function") rt.imgImportMap(o.imgs);
            rt.save(); rt.renderAll(); rt.publishNow();
            rt.flashChip("📥 已将当前团本剧本替换为《" + title + "》（玩家卡与日志已保留）");
          }
        });
      } catch (e) {
        ui.tell("解析剧本模板失败：" + e.message);
      }
    };
    rd.readAsText(f);
  };

  rt.scenarioTools = { renderPubFormulas: renderPubFormulas };
})(window.__COC_RT);
