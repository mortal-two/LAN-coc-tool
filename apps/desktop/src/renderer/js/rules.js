/* ============================================================
   CoC 7e Rules Engine (pure JS, usable in browser and Node tests)
   ============================================================ */
(function (root) {
  "use strict";

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function d(n, rng) {
    var r = typeof rng === "function" ? rng() : Math.random();
    return 1 + Math.floor(r * n);
  }

  /* Percentile roll supporting normal, 1~2 bonus dice, 1~2 penalty dice */
  function rollPercentile(bp, rng) {
    var u = d(10, rng) - 1;
    var count = (bp === "bonus2" || bp === "penalty2") ? 3 : ((bp === "bonus" || bp === "penalty") ? 2 : 1);
    var tens = [];
    for (var i = 0; i < count; i++) tens.push(d(10, rng) - 1);
    var isBonus = (bp === "bonus" || bp === "bonus2");
    var isPenalty = (bp === "penalty" || bp === "penalty2");
    var candidates = tens.map(function (t) { var v = t * 10 + u; return v === 0 ? 100 : v; });
    var val = candidates[0];
    if (isBonus) val = Math.min.apply(null, candidates);
    else if (isPenalty) val = Math.max.apply(null, candidates);
    return { val: val, unit: u, tens: tens, candidates: candidates, bp: bp || "normal" };
  }

  var DEFAULT_HOUSE_RULES = {
    strictCatalog: true,  // 严格按 CoC 7e 规则表（武器种类锁定骰点、职业从内置表选择）
    burnSan: true,        // 允许燃运改判 SanCheck
    burnFumble: false,    // 允许燃运强救大失败
    critZeroSan: true,    // SanCheck 大成功免扣理智
    growthOnFail: false,  // 技能检定失败也打成长勾
    growthFloor1: false,  // 幕间成长未过保底 +1
    pulpHp: false,        // 纸浆双倍体力 HP = floor((CON+SIZ)/5)
    luckRecover: true,    // 幕间开放幸运恢复检定
    customNote: ""        // KP 补充村规说明
  };

  var HOUSE_RULE_ITEMS = [
    { key: "strictCatalog", name: "📐 严格按 7e 规则表（武器/职业）", desc: "开启后武器伤害骰点按 CoC 7e 内置武器种类自动锁定（仅自定义武器名），职业限定从内置 229 种官方职业中选择；关闭后允许自由修改职业与武器骰点。" },
    { key: "burnSan", name: "🔥 燃运可改判 SanCheck", desc: "允许消耗幸运把失败的理智检定改为成功（原版 7e 禁止）。" },
    { key: "burnFumble", name: "🔥 燃运可救大失败", desc: "允许消耗幸运强行把大失败改成常规成功（原版 7e 禁止）。" },
    { key: "critZeroSan", name: "🛡 SC 大成功免掉理智", desc: "理智检定掷出大成功时强制掉 0 SAN，免扣原本成功时的固定掉值。" },
    { key: "growthOnFail", name: "📈 检定失败也打成长勾", desc: "常规仅成功打勾；开启后技能检定失败也会自动勾选幕间成长。" },
    { key: "growthFloor1", name: "🌱 幕间成长未过保底 +1", desc: "幕间成长掷 d100 未大于当前技能值时，仍保底获得 +1 点成长。" },
    { key: "pulpHp", name: "❤️ 纸浆双倍体力（防暴毙）", desc: "体力上限改为 (CON+SIZ)/5（原版 /10），重伤阈值同步重算。" },
    { key: "luckRecover", name: "🍀 幕间开放幸运恢复", desc: "幕间成长窗口提供一键「幸运恢复」：掷 d100 > 当前幸运则 +1d10。" }
  ];

  function normalizeHouseRules(raw) {
    var src = (raw && typeof raw === "object") ? raw : {};
    var out = {};
    for (var i = 0; i < HOUSE_RULE_ITEMS.length; i++) {
      var k = HOUSE_RULE_ITEMS[i].key;
      out[k] = src[k] !== undefined ? !!src[k] : !!DEFAULT_HOUSE_RULES[k];
    }
    out.customNote = String(src.customNote || "").slice(0, 160);
    return out;
  }

  /* Rule modes:
     - "house":   01-05 crit, 95-100 fumble (most common simplified house rule)
     - "strict3": 01-03 crit, 98-100 fumble (common stricter house rule)
     - "7e":      01 crit; skill < 50 => 96-100 fumble, skill >= 50 => 100 fumble */
  function judge(skill, roll, ruleMode) {
    var s = Math.max(0, Math.round(+skill || 0));
    var r = Math.round(+roll || 0);
    var mode = (ruleMode === "7e" || ruleMode === "strict3") ? ruleMode : "house";
    var extreme = Math.floor(s / 5), hard = Math.floor(s / 2);
    var level, label, cls, rank;
    var isCrit = mode === "7e" ? (r === 1) : (mode === "strict3" ? (r <= 3) : (r <= 5));
    var isFumble = mode === "7e" ? (s < 50 ? r >= 96 : r === 100) : (mode === "strict3" ? (r >= 98) : (r >= 95));
    if (isCrit) {
      level = "crit"; label = "大成功"; cls = "v-extreme"; rank = 5;
    } else if (isFumble) {
      level = "fumble"; label = "大失败"; cls = "v-fumble"; rank = 0;
    } else if (r <= extreme && extreme > 0) {
      level = "extreme"; label = "极难成功"; cls = "v-extreme"; rank = 4;
    } else if (r <= hard && hard > 0) {
      level = "hard"; label = "困难成功"; cls = "v-success"; rank = 3;
    } else if (r <= s) {
      level = "success"; label = "常规成功"; cls = "v-success"; rank = 2;
    } else {
      level = "fail"; label = "失败"; cls = "v-fail"; rank = 1;
    }
    return { level: level, label: label, cls: cls, rank: rank, extreme: extreme, hard: hard, crit: isCrit, fumble: isFumble, mode: mode };
  }

  /* CoC 7e Opposed Roll comparison:
     Higher success tier wins; if both succeed at same tier, higher skill value wins;
     if still tied or both fail, tie / both fail. */
  function compareOpposed(a, b) {
    var ra = a.j.rank, rb = b.j.rank;
    var aPass = ra >= 2, bPass = rb >= 2;
    if (!aPass && !bPass) return { winner: "none", text: "双方均失败" };
    if (ra > rb) return { winner: "a", text: a.name + " 胜出（" + a.j.label + " > " + b.j.label + "）" };
    if (rb > ra) return { winner: "b", text: b.name + " 胜出（" + b.j.label + " > " + a.j.label + "）" };
    if (a.target > b.target) return { winner: "a", text: a.name + " 胜出（同为" + a.j.label + "，技能值 " + a.target + " > " + b.target + "）" };
    if (b.target > a.target) return { winner: "b", text: b.name + " 胜出（同为" + b.j.label + "，技能值 " + b.target + " > " + a.target + "）" };
    return { winner: "tie", text: "完全平局（同为" + a.j.label + "且技能值相同，按规则重骰或由 KP 裁定）" };
  }

  /* Parse & roll dice expression like 2d6+3, 1d100, d8, 3, -1d4 */
  function rollExpr(expr, rng) {
    expr = String(expr || "").replace(/\s+/g, "").toLowerCase();
    var total = 0, parts = [], m;
    var groups = expr.split(/(?=[+-])/);
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i]; if (!g) continue;
      var sign = 1;
      if (g[0] === "+") { g = g.slice(1); } else if (g[0] === "-") { sign = -1; g = g.slice(1); }
      if (/^\d+d\d+$/.test(g)) {
        m = /^(\d+)d(\d+)$/.exec(g);
        var cnt = Math.min(200, +m[1]), face = Math.max(1, +m[2]), rolls = [];
        for (var j = 0; j < cnt; j++) { rolls.push(d(face, rng)); }
        var s = rolls.reduce(function (a, b) { return a + b; }, 0);
        total += sign * s; parts.push((sign < 0 ? "- " : "+ ") + cnt + "d" + face + "[" + rolls.join(",") + "]");
      } else if (/^\d+$/.test(g)) {
        total += sign * (+g); parts.push((sign < 0 ? "- " : "+ ") + g);
      } else if (/^d\d+$/.test(g)) {
        m = /^d(\d+)$/.exec(g); var f = Math.max(1, +m[1]), r = d(f, rng);
        total += sign * r; parts.push((sign < 0 ? "- " : "+ ") + "1d" + f + "[" + r + "]");
      }
    }
    return { total: total, detail: parts.join("  ") };
  }

  function rollLoss(succExpr, failExpr, rng) {
    var ra = rollExpr(String(succExpr == null ? "" : succExpr).trim() || "0", rng);
    var rb = rollExpr(String(failExpr == null ? "" : failExpr).trim() || "0", rng);
    return { succ: Math.max(0, ra.total), fail: Math.max(0, rb.total), succDetail: ra.detail, failDetail: rb.detail };
  }

  /* Standard CoC 7e Damage Bonus & Build table */
  function dbBuild(str, siz) {
    var t = (+str || 0) + (+siz || 0);
    if (t <= 64) return { db: "-2", build: -2 };
    if (t <= 84) return { db: "-1", build: -1 };
    if (t <= 124) return { db: "0", build: 0 };
    if (t <= 164) return { db: "+1d4", build: 1 };
    if (t <= 204) return { db: "+1d6", build: 2 };
    if (t <= 284) return { db: "+2d6", build: 3 };
    var extra = Math.ceil((t - 284) / 80);
    return { db: "+" + (2 + extra) + "d6", build: 3 + extra };
  }

  /* Half DB (rounded down, e.g. +1d4 -> +1d2, +1d6 -> +1d3, -2 -> -1) */
  function halfDbExpr(dbStr) {
    var s = String(dbStr || "0").trim();
    if (!s || s === "0" || s === "—") return "0";
    if (s === "-2") return "-1";
    if (s === "-1") return "-1";
    var m = /^([+-]?)(\d*)d(\d+)$/i.exec(s);
    if (m) {
      var sign = m[1] || "+", cnt = +(m[2] || 1), face = +m[3];
      return sign + cnt + "d" + Math.max(1, Math.floor(face / 2));
    }
    return s;
  }

  /* Standard CoC 7e MOV calculation */
  function calcMov(str, dex, siz, age) {
    var st = +str || 0, dx = +dex || 0, sz = +siz || 0, ag = +age || 0;
    var mov = 8;
    if (dx < sz && st < sz) mov = 7;
    else if (dx > sz && st > sz) mov = 9;
    if (ag >= 80) mov -= 5;
    else if (ag >= 70) mov -= 4;
    else if (ag >= 60) mov -= 3;
    else if (ag >= 50) mov -= 2;
    else if (ag >= 40) mov -= 1;
    return Math.max(1, mov);
  }

  /* Derived attributes (CoC 7e: Know = EDU, Idea = INT, Major Wound >= floor(HP/2); supports Pulp double HP house rule) */
  function derived(inv, houseRules) {
    var a = (inv && inv.attributes) || {};
    var hr = houseRules || {};
    var hp = Math.floor(((+a.con || 0) + (+a.siz || 0)) / (hr.pulpHp ? 5 : 10));
    var mp = Math.floor((+a.pow || 0) / 5);
    var dbb = dbBuild(a.str, a.siz);
    return {
      hpMax: hp,
      mpMax: mp,
      sanInit: clamp(Math.floor(+a.pow || 0), 0, 99),
      luckMax: clamp(Math.floor(+a.luck || 0), 0, 99),
      idea: Math.floor(+a.int || 0),
      know: Math.floor(+a.edu || 0),
      db: dbb.db,
      build: dbb.build,
      majorWound: Math.max(1, Math.floor(hp / 2)),
      movSuggest: calcMov(a.str, a.dex, a.siz, inv && inv.age)
    };
  }

  /* Standard CoC 7e weapons presets (distinguishing melee vs ranged & DB mode) */
  var WEAPON_PRESETS = [
    { name: "拳/脚", expr: "1d3", dbMode: "full", melee: true },
    { name: "匕首", expr: "1d4", dbMode: "full", melee: true },
    { name: "刀/棍", expr: "1d8", dbMode: "full", melee: true },
    { name: "手斧", expr: "1d6+1", dbMode: "full", melee: true },
    { name: "投掷/弓", expr: "1d6", dbMode: "half", melee: false },
    { name: "手枪(.38/.45)", expr: "1d10", dbMode: "none", melee: false },
    { name: "霰弹(近)", expr: "4d6", dbMode: "none", melee: false },
    { name: "步枪", expr: "2d6+4", dbMode: "none", melee: false }
  ];

  /* Compute weapon damage with proper DB handling and >= 0 floor */
  function rollWeaponDamage(expr, dbStr, dbMode, rng) {
    var base = rollExpr(expr, rng);
    var total = base.total;
    var dbAdd = "";
    var mode = dbMode || "none";
    if (mode !== "none" && dbStr && dbStr !== "—" && dbStr !== "0") {
      var useExpr = mode === "half" ? halfDbExpr(dbStr) : String(dbStr);
      if (useExpr && useExpr !== "0") {
        var dbr = rollExpr(useExpr, rng);
        total += dbr.total;
        dbAdd = (mode === "half" ? " +半DB(" : " +DB(") + dbr.detail + ")";
      }
    }
    total = Math.max(0, total);
    return { total: total, detail: base.detail, dbAdd: dbAdd };
  }

  /* CoC 7e Random Investigator Attribute Roll */
  function rollCoc7eAttributes(rng) {
    var r3 = function () { return (d(6, rng) + d(6, rng) + d(6, rng)) * 5; };
    var r2 = function () { return (d(6, rng) + d(6, rng) + 6) * 5; };
    var attrs = {
      str: r3(), con: r3(), siz: r2(), dex: r3(), app: r3(),
      int: r2(), pow: r3(), edu: r2(), luck: r3()
    };
    var sumNoLuck = attrs.str + attrs.con + attrs.siz + attrs.dex + attrs.app + attrs.int + attrs.pow + attrs.edu;
    return { attributes: attrs, sumNoLuck: sumNoLuck, sumWithLuck: sumNoLuck + attrs.luck };
  }

  /* CoC 7e Bouts of Madness — Real-Time (即时症状 1d10) */
  var BOUT_MADNESS = [
    { id: 1, name: "失忆", desc: "调查员想不起上次身处安全地点之后发生的事，持续 1d10 轮。" },
    { id: 2, name: "假性残疾", desc: "调查员陷入心理性失明、失聪或肢体麻痹，持续 1d10 轮。" },
    { id: 3, name: "暴力倾向", desc: "调查员红眼暴怒，不分敌我地攻击周围一切目标，持续 1d10 轮。" },
    { id: 4, name: "偏执", desc: "调查员陷入严重偏执，觉得所有人都在密谋害自己，持续 1d10 轮。" },
    { id: 5, name: "人际依赖", desc: "调查员把在场某人当成重要之人，并按对方关系采取极端行动，持续 1d10 轮。" },
    { id: 6, name: "昏厥", desc: "调查员当场晕倒，1d10 轮后才会苏醒。" },
    { id: 7, name: "逃避行为", desc: "调查员不顾一切地用尽办法逃离现场，持续 1d10 轮。" },
    { id: 8, name: "竭斯底里", desc: "调查员陷入狂笑、痛哭、尖叫或胡言乱语，无法正常行动，持续 1d10 轮。" },
    { id: 9, name: "恐惧症", desc: "调查员获得一项新的恐惧症（可从恐惧表随机抽取），持续 1d10 轮并在潜伏期挥之不去。" },
    { id: 10, name: "躁狂症", desc: "调查员获得一项新的躁狂症（可从躁狂表随机抽取），持续 1d10 轮并在潜伏期挥之不去。" }
  ];

  /* CoC 7e Bouts of Madness — Summary (总结症状 1d10) */
  var SUMMARY_MADNESS = [
    { id: 1, name: "失忆", desc: "调查员在陌生处醒来，完全不记得过去 1d10 小时内自己做过什么。" },
    { id: 2, name: "被窃", desc: "调查员在 1d10 小时后清醒，发现随身财物被偷或遗失（重要物品由 KP 裁定）。" },
    { id: 3, name: "遍体鳞伤", desc: "调查员在 1d10 小时后清醒，发现自己受了伤（HP 降为当前一半，不致重伤）。" },
    { id: 4, name: "暴力倾向", desc: "调查员在 1d10 小时后清醒，满手血污或身旁一片狼藉，记不清自己袭击了谁。" },
    { id: 5, name: "极端信念", desc: "调查员开始狂热且偏执地宣扬某种思想或信仰，并按此行动了 1d10 小时。" },
    { id: 6, name: "重要之人", desc: "调查员在过去 1d10 小时里不顾一切地试图接近或保护背景中的重要之人。" },
    { id: 7, name: "被收容", desc: "调查员在精神病院、警局拘留室或诊所中醒来，渐渐回想起被带走的片段。" },
    { id: 8, name: "逃避行为", desc: "调查员在 1d10 小时后发现自己身处极远的陌生郊外、车站或旅馆。" },
    { id: 9, name: "恐惧症", desc: "调查员获得一项新的恐惧症，并在 1d10 小时内想尽办法躲避恐惧源。" },
    { id: 10, name: "躁狂症", desc: "调查员获得一项新的躁狂症，并在 1d10 小时内沉浸于这种强迫行为。" }
  ];

  var PHOBIAS = [
    "幽闭恐惧症（密闭空间）", "黑暗恐惧症（黑暗）", "深水恐惧症（深水/海洋）", "尖锐物恐惧症（利器）",
    "血液恐惧症（血液）", "尸体恐惧症（尸体）", "火焰恐惧症（火焰）", "高处恐惧症（高空）",
    "独处恐惧症（孤身一人）", "人群恐惧症（拥挤人群）", "蜘蛛/虫类恐惧症", "雷电恐惧症（雷暴）",
    "镜子恐惧症（镜面反射）", "声音恐惧症（巨响或低语）", "未知/陌生人恐惧症", "宗教器物恐惧症"
  ];

  var MANIAS = [
    "洁癖强迫（不停清洗）", "纵火癖（痴迷火焰）", "盗窃癖（顺手牵羊）", "囤积癖（收集无用杂物）",
    "书写狂（不停记笔记/画符）", "计数癖（反复数数）", "谎言癖（忍不住编造谎话）", "仪式强迫（重复特定动作）",
    "偏执求证（反复检查门锁/线索）", "收藏癖（执着收集特定物品）", "碎语狂（不停自言自语）", "求知狂（不顾危险追查禁忌）"
  ];

  function rollMadness(kind, rng) {
    var list = kind === "summary" ? SUMMARY_MADNESS : BOUT_MADNESS;
    var idx = d(list.length, rng) - 1;
    var item = list[idx];
    var dur = d(10, rng);
    var extra = "";
    if (item.id === 9) extra = "随机恐惧症：" + PHOBIAS[d(PHOBIAS.length, rng) - 1];
    else if (item.id === 10) extra = "随机躁狂症：" + MANIAS[d(MANIAS.length, rng) - 1];
    return {
      kind: kind === "summary" ? "summary" : "realtime",
      roll: idx + 1,
      name: item.name,
      desc: item.desc,
      duration: dur,
      durationUnit: kind === "summary" ? "小时" : "轮",
      extra: extra
    };
  }

  /* Skill growth check (CoC 7e): roll d100; if roll > current or roll >= 96, gain +1d10 (capped at 99).
     With houseRules.growthFloor1, even a failed growth check grants a +1 floor bonus (capped at 99). */
  function rollSkillGrowth(currentVal, rng, houseRules) {
    var cur = Math.max(0, Math.round(+currentVal || 0));
    var check = d(100, rng);
    var improved = (check > cur) || (check >= 96);
    var floorBonus = false;
    var gain = improved ? d(10, rng) : 0;
    if (!improved && houseRules && houseRules.growthFloor1 && cur < 99) {
      improved = true;
      floorBonus = true;
      gain = 1;
    }
    var next = Math.min(99, cur + gain);
    return { before: cur, check: check, improved: improved, floorBonus: floorBonus, gain: gain, after: next };
  }

  /* Interlude luck recovery (7e optional / house rule): roll d100; if roll > current luck, gain +1d10 (capped at 99) */
  function rollLuckRecovery(currentLuck, rng) {
    var cur = clamp(Math.round(+currentLuck || 0), 0, 99);
    var check = d(100, rng);
    var improved = check > cur;
    var gain = improved ? d(10, rng) : 0;
    var next = Math.min(99, cur + gain);
    return { before: cur, check: check, improved: improved, gain: gain, after: next };
  }

  var api = {
    DEFAULT_HOUSE_RULES: DEFAULT_HOUSE_RULES,
    HOUSE_RULE_ITEMS: HOUSE_RULE_ITEMS,
    normalizeHouseRules: normalizeHouseRules,
    clamp: clamp,
    d: d,
    rollPercentile: rollPercentile,
    judge: judge,
    compareOpposed: compareOpposed,
    rollExpr: rollExpr,
    rollLoss: rollLoss,
    dbBuild: dbBuild,
    halfDbExpr: halfDbExpr,
    calcMov: calcMov,
    derived: derived,
    WEAPON_PRESETS: WEAPON_PRESETS,
    rollWeaponDamage: rollWeaponDamage,
    rollCoc7eAttributes: rollCoc7eAttributes,
    BOUT_MADNESS: BOUT_MADNESS,
    SUMMARY_MADNESS: SUMMARY_MADNESS,
    PHOBIAS: PHOBIAS,
    MANIAS: MANIAS,
    rollMadness: rollMadness,
    rollSkillGrowth: rollSkillGrowth,
    rollLuckRecovery: rollLuckRecovery
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.COC_RULES = api;
})(typeof window !== "undefined" ? window : globalThis);
