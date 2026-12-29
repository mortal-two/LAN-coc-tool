/* ============================================================
   PL / KP / NPC 头像与立绘工坊 · 外部免费捏脸 / AI 立绘接入
   依赖 window.__COC_RT（由 console-app.js 初始化）
   ============================================================ */
(function (rt) {
  if (!rt) return;
  var $ = rt.$, esc = rt.esc, app = rt.app, ui = rt.ui;

  var KP_AV_LS = "coc_kp_avatar_v1";
  var AV_MODAL = { open: false, kind: "", id: "" };

  var PORTRAIT_SITES = [
    { group: "picrew", name: "🎨 捏咔 Neka", tag: "国内直连 · 免费捏脸", desc: "大量二次元/复古 TRPG 头像与半身立绘模板", url: "https://www.neka.cc/" },
    { group: "picrew", name: "🧩 Picrew 捏脸", tag: "免费捏脸站", desc: "全球最丰富的免费角色立绘与头像捏脸社区", url: "https://picrew.me/zh" },
    { group: "picrew", name: "🎲 Charat 捏脸", tag: "免费日系立绘", desc: "支持头像、Q版与半身立绘快速搭配导出", url: "https://charat.me/" },
    { group: "ai", name: "✨ 即梦 AI", tag: "国内直连 · 免费额度", desc: "中文提示词直出高质量角色半身立绘", url: "https://jimeng.jianying.com/" },
    { group: "ai", name: "🌌 通义万相", tag: "国内直连 · 免费生成", desc: "支持写实油画、水彩、复古手绘风立绘", url: "https://tongyi.aliyun.com/wanxiang/" },
    { group: "ai", name: "🖌 LiblibAI 哩布", tag: "国内直连 · 模组立绘", desc: "丰富二次元与克苏鲁哥特风格生图模型", url: "https://www.liblib.art/" },
    { group: "ai", name: "🎭 Bing 生图", tag: "免费 DALL·E", desc: "英文/中文描述快速生成 1920s 调查员立绘", url: "https://www.bing.com/images/create" }
  ];

  function initials(name, fallback) {
    if (window.COC_MAP && typeof window.COC_MAP.avatarInitials === "function") {
      return window.COC_MAP.avatarInitials(name, fallback);
    }
    var s = String(name || "").trim();
    return s ? Array.from(s).slice(0, 2).join("") : String(fallback || "?");
  }

  function palette(name, kind, dead) {
    if (window.COC_MAP && typeof window.COC_MAP.avatarColor === "function") {
      return window.COC_MAP.avatarColor(name, kind, dead);
    }
    return { bg: "#2b4269", fg: "#f9eed4", ring: "#c8a24b" };
  }

  function avatarBadgeHtml(imgId, name, kind, opts) {
    opts = opts || {};
    var size = Math.max(18, Math.min(96, +opts.size || 32));
    var dead = !!opts.dead;
    var k = /^(pc|npc|kp)$/.test(kind) ? kind : "pc";
    var pal = palette(name, k, dead);
    var abbr = initials(name, k === "kp" ? "KP" : (k === "pc" ? "PL" : "NP"));
    var fontSize = abbr.length <= 1 ? Math.round(size * 0.46) : Math.round(size * 0.36);
    var cls = "av-circle av-" + k + (dead ? " av-dead" : "") + (opts.onclick ? " av-click" : "") + (opts.cls ? " " + opts.cls : "");
    var clickAttr = opts.onclick ? (' onclick="' + opts.onclick + '"') : "";
    var titleAttr = opts.title ? (' title="' + esc(opts.title) + '"') : "";
    var imgTag = imgId ? ('<img data-imgsrc="' + esc(imgId) + '" data-avimg="1" alt="">') : "";
    return '<span class="' + cls + '" style="width:' + size + 'px;height:' + size + 'px;background:' + pal.bg + ';font-size:' + fontSize + 'px"' + clickAttr + titleAttr + '>' +
      '<span class="av-txt">' + esc(abbr) + '</span>' + imgTag + '</span>';
  }

  function loadKpDefaultAvatar() {
    if (!rt.isKpSide()) return;
    if (rt.state && rt.state.kpAvatar && rt.imgGet(rt.state.kpAvatar)) return;
    try {
      var saved = JSON.parse(localStorage.getItem(KP_AV_LS) || "null");
      if (saved && saved.id && saved.data) {
        if (!rt.imgGet(saved.id)) rt.imgPut(saved.id, saved.data);
        if (rt.state && !rt.state.kpAvatar) rt.state.kpAvatar = saved.id;
      }
    } catch (e) {}
  }

  function saveKpDefaultAvatar(id, data) {
    try {
      if (id && data) localStorage.setItem(KP_AV_LS, JSON.stringify({ id: id, data: data }));
      else localStorage.removeItem(KP_AV_LS);
    } catch (e) {}
  }

  function renderKpAvatarBtn() {
    var btn = $("kpAvatarBtn");
    if (!btn) return;
    if (!rt.isKpSide()) { btn.style.display = "none"; return; }
    btn.style.display = "inline-flex";
    var avId = (rt.state && rt.state.kpAvatar) || "";
    btn.innerHTML = avatarBadgeHtml(avId, "KP", "kp", { size: 30 }) + '<span style="font-size:11.5px;opacity:.9">KP立绘</span>';
    rt.bindImgs(btn);
  }

  function resolveTarget(kind, id) {
    if (kind === "kp") {
      return {
        kind: "kp", id: "__kp", name: "守密人 KP", role: "守密人",
        avatar: (rt.state && rt.state.kpAvatar) || "",
        dead: false, canEdit: rt.isKpSide()
      };
    }
    if (kind === "pc") {
      var inv = id ? rt.findInv(id) : null;
      if (!inv) return null;
      var mine = typeof rt.isLocalInv === "function" ? rt.isLocalInv(inv) : true;
      return {
        kind: "pc", id: inv.id, name: rt.invPlain(inv),
        occupation: inv.occupation || "", concept: inv.concept || "", age: inv.age || "",
        avatar: inv.avatar || "", dead: !!(inv.status && inv.status.dead),
        canEdit: rt.canAct() && (rt.isKpSide() || mine),
        obj: inv
      };
    }
    if (kind === "npc") {
      var sc = (rt.state && rt.state.scenario) || {};
      var npc = id ? rt.findIn(sc.npcs || [], id) : null;
      if (!npc) return null;
      return {
        kind: "npc", id: npc.id, name: (npc.name || "无名 NPC") + rt.npcHtag(npc),
        role: npc.role || "",
        avatar: npc.avatar || "", dead: false,
        canEdit: rt.isKpSide(),
        obj: npc
      };
    }
    return null;
  }

  function buildPortraitPrompt(t) {
    if (!t) return "";
    if (t.kind === "kp") {
      return "克苏鲁的呼唤 TRPG 守密人半身立绘，神秘复古黑衣绅士/学者，手提煤油灯，1920年代洛夫克拉夫特诡秘氛围，暗金复古油画水彩插画风，清晰面部居中偏上，高细节头像";
    }
    if (t.kind === "pc") {
      var bits = ["1920年代克苏鲁跑团调查员半身立绘"];
      if (t.occupation) bits.push("职业：" + t.occupation);
      if (t.concept) bits.push("形象气质：" + t.concept);
      if (t.age) bits.push("约" + t.age + "岁");
      bits.push("复古怀旧手绘水彩质感，清晰面部构图居中偏上，暗色氛围背景，高质量角色立绘头像");
      return bits.join("，");
    }
    var nbits = ["1920年代克苏鲁跑团 NPC 半身立绘", "角色：" + (t.name || "神秘人物")];
    if (t.role) nbits.push("身份设定：" + t.role);
    nbits.push("悬疑诡秘光影，复古插画质感，清晰面部构图居中偏上，适合作为圆形角色头像");
    return nbits.join("，");
  }

  function applyAvatarFile(file) {
    if (!file || !/^image\//i.test(file.type || "")) {
      rt.flashChip("请选择或粘贴图片文件（PNG / JPG / WebP）", true);
      return;
    }
    var target = resolveTarget(AV_MODAL.kind, AV_MODAL.id);
    if (!target || !target.canEdit) {
      rt.flashChip("当前身份无法修改此立绘头像", true);
      return;
    }
    rt.fileToImg(file, { maxSide: 900, quality: 0.86 }).then(function (r) {
      if (rt.imgUsedBytes() + r.data.length > rt.IMG_BUDGET) {
        rt.flashChip("本机图片存储空间已满，请先删掉几张旧图再上传", true);
        return;
      }
      var iid = "av_" + rt.uid();
      if (!rt.imgPut(iid, r.data)) return;
      var oldId = target.avatar;
      if (target.kind === "kp") {
        rt.state.kpAvatar = iid;
        saveKpDefaultAvatar(iid, r.data);
      } else if (target.obj) {
        target.obj.avatar = iid;
      }
      if (oldId && oldId !== iid) rt.imgDrop(oldId);
      rt.save();
      rt.renderAll();
      renderKpAvatarBtn();
      renderAvatarModal();
      rt.publishNow();
      if (rt.NET.online) rt.serveImgs([iid]);
      if (rt.cloud && typeof rt.cloud.scheduleCloudBackup === "function") rt.cloud.scheduleCloudBackup();
      rt.flashChip("🎨 已更新「" + target.name + "」立绘头像（地图图钉与对话已同步）");
    }).catch(function () {
      rt.flashChip("图片读取失败，请重试", true);
    });
  }

  function renderAvatarModal() {
    var mask = $("avatarModal"), body = $("avatarModalBody"), title = $("avatarModalTitle");
    if (!mask || !body || !AV_MODAL.open) return;
    var t = resolveTarget(AV_MODAL.kind, AV_MODAL.id);
    if (!t) { app.closeAvatarStudio(); return; }
    var kindLabel = t.kind === "kp" ? "守密人 KP" : (t.kind === "pc" ? "调查员 PL" : "NPC");
    if (title) title.textContent = "🎨 立绘 / 头像工坊 · " + kindLabel + "（" + t.name + "）";

    var hasImg = !!(t.avatar && rt.imgGet(t.avatar));
    var portraitInner = hasImg
      ? ('<img data-imgsrc="' + esc(t.avatar) + '" data-avimg="1" alt="" style="cursor:pointer" onclick="app.viewAvatarFull(\'' + esc(t.avatar) + '\',\'' + esc(t.name) + '\')" title="点击查看高清完整立绘">')
      : ('<div style="text-align:center;padding:10px">' + avatarBadgeHtml("", t.name, t.kind, { size: 72, dead: t.dead }) +
         '<div class="dim" style="margin-top:8px;font-size:11.5px">未上传立绘<br>当前使用默认名字图片</div></div>');

    var pinPreview = '<div class="av-pin-preview">' +
      avatarBadgeHtml(t.avatar, t.name, t.kind, { size: 42, dead: t.dead }) +
      '<span class="dim" style="font-size:11px">地图图钉效果</span>' +
    '</div>';

    var editControls = t.canEdit
      ? ('<div style="flex:1;min-width:200px;display:flex;flex-direction:column;gap:8px">' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
            '<label class="sm" style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;margin:0;padding:6px 12px;border-radius:7px;background:var(--gold);color:#14101c;font-weight:600;font-size:12.5px">📁 上传本地立绘/头像<input type="file" id="avFileInput" accept="image/*" style="display:none"></label>' +
            '<button type="button" class="sm ghost" onclick="app.pasteAvatarFromClipboard()">📋 粘贴剪贴板图片</button>' +
            (hasImg ? '<button type="button" class="sm ghost" onclick="app.viewAvatarFull(\'' + esc(t.avatar) + '\',\'' + esc(t.name) + '\')">🔍 看完整立绘</button>' : '') +
            (hasImg ? '<button type="button" class="sm danger ghost" onclick="app.clearAvatarCurrent()">🗑 恢复名字图片</button>' : '') +
          '</div>' +
          '<div class="dim" style="font-size:12px;line-height:1.55">' +
            '• 立绘会以高清比例保存（点头像可看完整大图），在地图图钉与对话中自动取景缩小为圆形头像。<br>' +
            '• 支持直接把图片<b>拖进此框</b>，或在弹窗打开时直接按 <b>Ctrl+V</b> 秒贴图片。' +
          '</div>' +
        '</div>')
      : ('<div style="flex:1;min-width:180px">' +
          '<div class="dim" style="font-size:12.5px;line-height:1.6">当前为只读视角，可点击左侧立绘查看大图。</div>' +
          (hasImg ? '<div style="margin-top:8px"><button type="button" class="sm" onclick="app.viewAvatarFull(\'' + esc(t.avatar) + '\',\'' + esc(t.name) + '\')">🔍 查看高清完整立绘</button></div>' : '') +
        '</div>');

    var externalSection = "";
    if (t.canEdit) {
      var picrewBtns = PORTRAIT_SITES.filter(function (s) { return s.group === "picrew"; }).map(function (s) {
        return '<button type="button" class="av-site-btn" onclick="app.openPortraitSite(\'' + s.url + '\')"><b>' + esc(s.name) + '</b><span style="color:#9fce95">' + esc(s.tag) + '</span><span>' + esc(s.desc) + '</span></button>';
      }).join("");
      var aiBtns = PORTRAIT_SITES.filter(function (s) { return s.group === "ai"; }).map(function (s) {
        return '<button type="button" class="av-site-btn" onclick="app.openPortraitSite(\'' + s.url + '\')"><b>' + esc(s.name) + '</b><span style="color:#b8d7f5">' + esc(s.tag) + '</span><span>' + esc(s.desc) + '</span></button>';
      }).join("");
      var promptText = buildPortraitPrompt(t);
      externalSection =
        '<div style="border-top:1px solid var(--line);padding-top:12px;margin-top:4px">' +
          '<div style="font-weight:600;color:var(--gold2);font-size:13px">✨ 免费捏脸 / AI 立绘生成（外部免费网站）</div>' +
          '<div class="dim" style="font-size:11.5px;margin-top:3px">💡 在外部网站捏好或生成立绘后，直接右键「复制图片」或截图，切回本窗口按 <b>Ctrl+V</b> 即可直接导入！</div>' +
          '<div style="margin-top:10px;font-size:12px;color:var(--muted)">🎭 免费捏脸网站（免写提示词，直接搭配立绘）：</div>' +
          '<div class="av-site-grid">' + picrewBtns + '</div>' +
          '<div style="margin-top:12px;font-size:12px;color:var(--muted)">🤖 免费 AI 生成立绘网站（可先复制下方自动生成的 CoC 角色提示词）：</div>' +
          '<div class="av-prompt-row">' +
            '<textarea id="avPromptBox">' + esc(promptText) + '</textarea>' +
            '<button type="button" class="sm ghost" style="flex:0 0 auto" onclick="app.copyAvatarPrompt()">📋 复制提示词</button>' +
          '</div>' +
          '<div class="av-site-grid">' + aiBtns + '</div>' +
        '</div>';
    }

    body.innerHTML =
      '<div class="av-studio-top" id="avDropZone">' +
        '<div class="av-portrait-box">' + portraitInner + '</div>' +
        pinPreview +
        editControls +
      '</div>' +
      externalSection;

    rt.bindImgs(body);
    var fileIn = $("avFileInput");
    if (fileIn) {
      fileIn.onchange = function (ev) {
        var f = ev && ev.target && ev.target.files && ev.target.files[0];
        if (ev && ev.target) ev.target.value = "";
        if (f) applyAvatarFile(f);
      };
    }
    var dz = $("avDropZone");
    if (dz && t.canEdit) {
      dz.ondragover = function (e) { e.preventDefault(); dz.classList.add("dragover"); };
      dz.ondragleave = function () { dz.classList.remove("dragover"); };
      dz.ondrop = function (e) {
        e.preventDefault(); dz.classList.remove("dragover");
        var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) applyAvatarFile(f);
      };
    }
  }

  function onWindowPaste(e) {
    if (!AV_MODAL.open) return;
    var items = e.clipboardData && e.clipboardData.items;
    if (!items || !items.length) return;
    for (var i = 0; i < items.length; i++) {
      if (items[i] && items[i].type && items[i].type.indexOf("image/") === 0) {
        var f = items[i].getAsFile();
        if (f) {
          e.preventDefault();
          applyAvatarFile(f);
          return;
        }
      }
    }
  }
  if (typeof document !== "undefined") {
    document.addEventListener("paste", onWindowPaste);
  }

  app.openAvatarStudio = function (kind, id) {
    AV_MODAL.kind = kind || "kp";
    AV_MODAL.id = id || "";
    AV_MODAL.open = true;
    var mask = $("avatarModal");
    if (mask) mask.style.display = "flex";
    renderAvatarModal();
  };

  app.closeAvatarStudio = function () {
    AV_MODAL.open = false;
    var mask = $("avatarModal");
    if (mask) mask.style.display = "none";
  };

  app.viewAvatarFull = function (imgId, caption) {
    if (!imgId) return;
    if (typeof rt.openImg === "function") rt.openImg(imgId, "", caption);
  };

  app.clearAvatarCurrent = function () {
    var t = resolveTarget(AV_MODAL.kind, AV_MODAL.id);
    if (!t || !t.canEdit) return;
    var oldId = t.avatar;
    if (t.kind === "kp") {
      rt.state.kpAvatar = "";
      saveKpDefaultAvatar("", "");
    } else if (t.obj) {
      t.obj.avatar = "";
    }
    if (oldId) rt.imgDrop(oldId);
    rt.save();
    rt.renderAll();
    renderKpAvatarBtn();
    renderAvatarModal();
    rt.publishNow();
    if (rt.cloud && typeof rt.cloud.scheduleCloudBackup === "function") rt.cloud.scheduleCloudBackup();
    rt.flashChip("已恢复默认名字图片");
  };

  app.pasteAvatarFromClipboard = function () {
    if (!navigator.clipboard || typeof navigator.clipboard.read !== "function") {
      rt.flashChip("请直接按键盘 Ctrl+V 粘贴刚复制的图片", false);
      return;
    }
    navigator.clipboard.read().then(function (items) {
      for (var i = 0; i < items.length; i++) {
        var imgType = (items[i].types || []).filter(function (tp) { return tp.indexOf("image/") === 0; })[0];
        if (imgType) {
          return items[i].getType(imgType).then(function (blob) { applyAvatarFile(blob); });
        }
      }
      rt.flashChip("剪贴板里没有图片：先在捏脸/AI 网站右键「复制图片」再回来点粘贴", true);
    }).catch(function () {
      rt.flashChip("请直接按键盘 Ctrl+V 粘贴图片（或点击「上传本地立绘」）", false);
    });
  };

  app.copyAvatarPrompt = function () {
    var box = $("avPromptBox");
    var txt = box ? box.value : "";
    if (!txt) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { rt.flashChip("📋 已复制角色立绘提示词，去 AI 网站粘贴即可生图"); }).catch(function () { rt.flashChip("请手动全选复制提示词"); });
    } else if (box) {
      box.select(); document.execCommand("copy");
      rt.flashChip("📋 已复制角色立绘提示词");
    }
  };

  app.openPortraitSite = function (url) {
    if (!url) return;
    if (window.cocDesktop && typeof window.cocDesktop.openPortraitSite === "function") {
      window.cocDesktop.openPortraitSite(url).then(function (r) {
        if (r && r.ok) rt.flashChip("🌐 已在系统浏览器打开立绘网站，复制图片后切回按 Ctrl+V 即可粘贴");
        else rt.flashChip((r && r.error) || "无法打开该站点", true);
      }).catch(function () { rt.flashChip("打开外部站点失败", true); });
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
    rt.flashChip("🌐 已在新标签页打开立绘网站，复制图片后切回按 Ctrl+V 即可粘贴");
  };

  rt.avatar = {
    PORTRAIT_SITES: PORTRAIT_SITES,
    avatarBadgeHtml: avatarBadgeHtml,
    renderKpAvatarBtn: renderKpAvatarBtn,
    loadKpDefaultAvatar: loadKpDefaultAvatar,
    buildPortraitPrompt: buildPortraitPrompt
  };
})(window.__COC_RT);
