/* ============================================================
   COC 7e KP Console — vanilla JS, localStorage persistence
   ============================================================ */
(function(){
"use strict";
var PKG = window.COC_ROLE || "kp";
function ls(suffix){ return "coc_" + PKG + "_" + suffix; }
var LS_KEY = ls("console_v1");
var LS_SLOTS = ls("slots_v1");
var LS_IMG = ls("img_v1");
var LS_CHATNAME = ls("chatname_v1");
var LS_SRV_AUTO = ls("srv_autooff_v1");
var PRODUCT = "跑团助手", VER = "1.2.0", BUILD_DATE = "2026-12-26";

var LS_CAMP = ls("campaigns_v1");
var CAMPAIGNS = null;
var CUR = null;

function campKey(slug){ return LS_KEY + "#" + slug; }
function slotKey(slug){ return LS_SLOTS + "#" + slug; }
function slugify(name){ var s=(name||"camp").trim().replace(/\s+/g,"-"); return s||("camp-"+Date.now()); }
function uniqueSlug(name){ var base=slugify(name); var s=base, i=2; while(CAMPAIGNS.some(function(c){return c.slug===s;})){ s=base+"-"+i; i++; } return s; }
function loadCampaignIndex(){ try{ var r=localStorage.getItem(LS_CAMP); var a=r?JSON.parse(r):null; return Array.isArray(a)?a:[]; }catch(e){ return []; } }
function writeCampaignIndex(){ try{ localStorage.setItem(LS_CAMP, JSON.stringify(CAMPAIGNS)); }catch(e){} }
function findCampBySlug(slug){ for(var i=0;i<CAMPAIGNS.length;i++){ if(CAMPAIGNS[i].slug===slug) return CAMPAIGNS[i]; } return null; }
function findCampByName(name){ for(var i=0;i<CAMPAIGNS.length;i++){ if(CAMPAIGNS[i].name===name) return CAMPAIGNS[i]; } return null; }
/* 团本列表那行"多久没碰过"：按天分档，太久就直说日期，不写"300 小时前" */
function campAgo(ts){ if(!ts) return "还没存过"; var n=Math.round((Date.now()-ts)/1000);
  if(n<60) return "刚刚"; if(n<3600) return Math.round(n/60)+" 分钟前"; if(n<86400) return Math.round(n/3600)+" 小时前";
  var d=Math.round(n/86400); return d===1?"昨天":(d<30?d+" 天前":modWhen(ts)); }
function ensureNet(c){ if(c && !c.net) c.net={password:""}; if(c && c.net.password==null) c.net.password=""; return c; }
/* 团本 ↔ 房间一一绑定：绑定的房间名存在 c.net.room，没单独改过就跟随团本名。
   切团本时联机跟着挪到这个房间；KP 在"联机"页改过房间名，这里就以改过的为准。 */
function roomOf(c){ if(!c) return ""; var r=(c.net&&c.net.room)||""; return r||c.name; }
/* 团本换了，联机跟着挪到这一本绑定的房间；要不要真挪、排不排队，都交给 netRepoint 判（挪不过去就退回读本机缓存） */
function followRoom(){ if(NET.online||NET.moving) app.netRepoint(roomOf(CUR)); }

function seedDemoCampaign(st, title){
  st.scenario = st.scenario || {title:"",scenes:[],locations:[],clues:[],npcs:[]};
  if(title!=null) st.scenario.title = title;
  /* 新团本不塞调查员：PL 自己建卡或导入，KP 端等对方提交——花名册一开始是空的 */
  st.investigators = []; st.myInvId = ""; st.active = null;
  st.scenario.npcs=[
    {id:uid(), name:"神秘委托人", role:"提供线索的匿名者", stats:"", checks:[{id:uid(),name:"话术",val:60},{id:uid(),name:"潜行",val:45}]},
    {id:uid(), name:"癫狂学者", role:"研究禁书的教授", stats:"", checks:[{id:uid(),name:"神秘学",val:65},{id:uid(),name:"侦查",val:50}]}
  ];
  return st;
}

function ensureCampaignState(slug){
  var raw=null; try{ raw=localStorage.getItem(campKey(slug)); }catch(e){}
  var st=null; if(raw){ try{ st=JSON.parse(raw); }catch(e){ st=null; } }
  if(st && st.investigators){ return st; }
  var c=findCampBySlug(slug);
  st = defaultState(); seedDemoCampaign(st, c?c.name:null);
  try{ localStorage.setItem(campKey(slug), JSON.stringify(st)); }catch(e){}
  return st;
}

function initCampaigns(){
  CAMPAIGNS = loadCampaignIndex();
  if(!CAMPAIGNS.length){
    var legacy=null; try{ var r=localStorage.getItem(LS_KEY); if(r) legacy=JSON.parse(r); }catch(e){}
    var name = (legacy && legacy.scenario && legacy.scenario.title) ? legacy.scenario.title : "默认团本";
    var slug = uniqueSlug(name);
    var c = ensureNet({slug:slug, name:name, updated:Date.now()});
    CAMPAIGNS.push(c);
    if(legacy && legacy.investigators){ try{ localStorage.setItem(campKey(slug), JSON.stringify(legacy)); }catch(e){} }
    try{ var sl=localStorage.getItem(LS_SLOTS); if(sl) localStorage.setItem(slotKey(slug), sl); }catch(e){}
    writeCampaignIndex();
  }
  var curSlug=null; try{ curSlug=localStorage.getItem(LS_CAMP+"#cur"); }catch(e){}
  if(!findCampBySlug(curSlug)) curSlug = CAMPAIGNS[0].slug;
  CUR = findCampBySlug(curSlug);
  ensureNet(CUR);
}
function setCur(slug){
  CUR=findCampBySlug(slug); ensureNet(CUR);
  try{ localStorage.setItem(LS_CAMP+"#cur", slug); }catch(e){}
  if (window.COC_MEDIA && CUR) {
    window.COC_MEDIA.hydrateBucket(PKG, CUR.slug, function(){ try{ bindImgs(document); }catch(e){} });
  }
}

var CORE_ATTRS = [
  ["str","力量"],["con","体质"],["siz","体型"],["dex","敏捷"],
  ["app","外貌"],["int","智力"],["pow","意志"],["edu","教育"],["luck","幸运"]
];

/* 技能表的初始行：只是建卡时的起点，之后每行都能改名、改数值、删除或新增 */
var DEFAULT_SKILLS = [
  /* 调查 */
  ["侦查 (Spot Hidden)",25],["聆听 (Listen)",20],["潜行 (Silent Move)",20],["窥探 (Peek)",10],
  ["图书馆使用 (Library Use)",20],["估价 (Appraise)",5],["追踪 (Track)",10],["摄影 (Photography)",10],
  ["寻宝 (Treasure Hunting)",5],["开锁 (Locksmith)",1],["伪装 (Disguise)",5],["扒窃 (Pick Pocket)",5],
  /* 社交 */
  ["心理学 (Psychology)",10],["说服 (Persuade)",10],["魅惑 (Charm)",15],["恐吓 (Intimidate)",15],
  ["话术 (Fast Talk)",5],["表演 (Acting)",5],["信用 (Credit Rating)",0],["交际 (Gossip)",10],
  ["议价 (Bartering)",5],["教学 (Teach)",10],["官僚体制 (Bureaucracy)",10],
  /* 学识 */
  ["历史 (History)",5],["神秘学 (Occult)",25],["克苏鲁神话 (Cthulhu Mythos)",0],["自然世界 (Natural World)",10],
  ["考古学 (Archaeology)",1],["人类学 (Anthropology)",1],["美术史 (Art History)",1],["宗教 (Theology)",1],
  ["语言学 (Linguistics)",1],["法医学 (Forensics)",1],["地质学 (Geology)",1],["天文学 (Astronomy)",1],
  /* 医术与心理 */
  ["急救 (First Aid)",30],["医学 (Medicine)",1],["药学 (Pharmacy)",1],["精神分析 (Psychoanalysis)",1],["毒理学 (Toxicology)",1],
  /* 战斗 */
  ["格斗 (Fighting/Brawl)",25],["格斗 (Fighting/Weapon)",25],
  ["手枪 (Firearms/Handgun)",20],["步枪 (Firearms/Rifle)",25],["冲锋枪 (Firearms/Submachine Gun)",20],
  ["投掷 (Throw)",20],
  /* 生活与机动 */
  ["驾车 (Drive Auto)",20],["骑术 (Ride)",5],["驾驶马车 (Drive Carriage)",5],["驾驶飞行器 (Pilot Aircraft)",1],
  ["攀爬 (Climb)",20],["游泳 (Swim)",25],["跳跃 (Jump)",20],["登山 (Mountaineering)",10],
  ["电气维修 (Electrical Repair)",10],["机械维修 (Mechanical Repair)",10],
  ["生火 (Fire Making)",10],["烹饪 (Cook)",10],["饮酒 (Drink)",20],
  /* 语言与技艺：数值由玩家按卡的设定填写 */
  ["语言(母语)",0],["外语 (Other Language)",1],["艺术/手艺 (Art/Craft)",5],["伪造 (Forgery)",5],
  ["计算机使用 (Computer Use)",5],["无线电 (Radio)",10],["化学 (Chemistry)",10]
];

var uid = function(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,6); };
var clamp = function(n,a,b){ return Math.max(a,Math.min(b,n)); };
var pad2 = function(n){ return (n<10?"0":"")+n; };

var R = window.COC_RULES;
function ruleMode(){ return (state && (state.ruleMode === "7e" || state.ruleMode === "strict3")) ? state.ruleMode : "house"; }
function houseRules(){ return R.normalizeHouseRules(state && state.houseRules); }
function d(n){ return R.d(n); }
function rollPercentile(bp){ return R.rollPercentile(bp); }
function judge(skill, roll){ return R.judge(skill, roll, ruleMode()); }
function rollExpr(expr){ return R.rollExpr(expr); }
function rollLoss(succExpr, failExpr){ return R.rollLoss(succExpr, failExpr); }
function dbBuild(str,siz){ return R.dbBuild(str, siz); }

/* ---------- state ---------- */
var state = defaultState();

function defaultState(){
  return { active:null, myInvId:"", investigators:[], scenario:{title:"",scenes:[],locations:[],clues:[],npcs:[],pubFormulas:[]}, log:[], running:false, ruleMode:"house", houseRules:R.normalizeHouseRules(null), clock:{on:false, t:18*60}, combat:{on:false, round:0, units:[], seq:0}, bcast:null };
}
/* ---------- 团内时钟（虚拟时间）：默认关闭，KP 自己开 ----------
   state.clock = { on: 有没有启用, t: 从第 1 天 00:00 起的分钟数 }，第几天由 t 现推，不另存。
   只有开着的时候「新产生」的记录才打虚拟时间戳（e.vt，必要时连带当时挂上的地点名 e.vl），
   开时钟之前记的旧条目一律不回填——不假装知道它们发生在几点。
   KP 那一份是权威：推一次时间就走一次快照，玩家端约 1.5 秒内跟着动；玩家端只读不能改。 */
function clock(){
  var c = state.clock;
  if(!c || typeof c.t !== "number" || !isFinite(c.t)) c = state.clock = { on:false, t:18*60 };
  if(c.t < 0) c.t = 0;
  c.on = !!c.on;
  return c;
}
function clockOn(){ return !!(state.clock && state.clock.on); }
function clockText(t){
  var d = Math.floor(t/1440) + 1, hm = ((t%1440) + 1440) % 1440;
  return (d > 1 ? "第"+d+"天 " : "") + pad2(Math.floor(hm/60)) + ":" + pad2(hm%60);
}
/* 一条记录的虚拟时间：没打戳的返回空串，调用处据此决定要不要多这一列 */
function vtLabel(e){
  if(!e || typeof e.vt !== "number") return "";
  return clockText(e.vt) + (e.vl ? " · " + e.vl : "");
}
/* 页面上那一枚：只写时刻，地点在这一行的索引标签里本来就有，不重复一遍 */
function vtTag(e){ return (e && typeof e.vt === "number") ? '<span class="vt">' + clockText(e.vt) + '</span>' : ""; }
/* 这条记录自己挂了哪个地点，就把那个地点名钉进时间戳；没挂就不编一个当前地点出来 */
function vtLocName(refs){
  if(!refs || !refs.length) return "";
  var sc = state.scenario || {}, l = (sc.locations || []).filter(function(x){
    return refs.some(function(r){ return r.t === "l" && r.id === x.id; });
  })[0];
  return (l && l.name) ? String(l.name) : "";
}

/* ---------- 战斗：先攻与轮次 ----------
   state.combat 只有 KP 那一份是权威的；PL 拿到的是 redactView 里的公开视图（state.combatPub），
   里面绝不包含 NPC 的血量、敏捷、护甲和伤害骰——玩家只看得到“谁先动手、第几轮、他倒没倒”。 */
function combat(){
  if(!state.combat) state.combat = {on:false, round:0, units:[], seq:0};
  if(!Array.isArray(state.combat.units)) state.combat.units = [];
  if(!state.combat.seq) state.combat.seq = 0;
  return state.combat;
}
function combatPub(){ var c = state.combatPub; return (c && Array.isArray(c.units)) ? c : {on:false, round:0, units:[]}; }
/* 这一屏该看哪一份：KP 端（含离线备团）看自己的，PL 端看下发的 */
function cview(){ return isKpSide() ? combat() : combatPub(); }
function cUnits(){ return cview().units || []; }
function cuBy(key){ return cUnits().filter(function(u){ return u.u === key; })[0] || null; }
/* NPC 的战斗数值：老卡没填就用一套能直接开打的默认值，路人（mob）默认人数无上限 */
function npcCt(n){
  var c = (n && n.ct) || {};
  return {
    hpMax: Math.max(1, parseInt(c.hpMax, 10) || 10),
    dex: Math.max(0, parseInt(c.dex, 10) || 0),
    armor: Math.max(0, parseInt(c.armor, 10) || 0),
    dmg: String(c.dmg || "1d6").trim() || "1d6",
    mob: c.mob === true,
    mobCount: (c.mobCount == null || c.mobCount === "") ? null : Math.max(1, parseInt(c.mobCount, 10) || 1)
  };
}
/* 先攻：敏捷大的先动；并列看体型；还并列就按入列先后。KP 之后可以手动挪 */
function cuSort(){
  var c = combat();
  c.units.sort(function(a,b){ return (b.dex - a.dex) || (b.siz - a.siz) || (a.seq - b.seq); });
}
function cuNameOf(u){
  if(u.k === "npc") return u.name + npcHrole(findIn((state.scenario || {}).npcs || [], u.ref)) + (u.idx ? "#" + u.idx : "");
  return u.name + (u.k === "inv" && invDead(findInv(u.ref)) ? "（已死亡）" : "");
}
/* 伤害落在谁身上：调查员直接走卡上的 HP（只有一个真相），NPC 个体走 unit.hp */
/* 倒没倒：KP 落账时写 u.down，PL 只拿到这个标记；调查员仍以卡上的 HP 为准 */
function cuIsDown(u){
  if(u.down) return true;
  if(u.k !== "inv") return false;
  var i = findInv(u.ref);
  return !!i && +((i.hp || {}).cur || 0) <= 0;
}
function invOfUnit(u){ return u.k === "inv" ? findInv(u.ref) : null; }
function newInvestigatorTemplate(name){
  var sk = {}; DEFAULT_SKILLS.forEach(function(s){ sk[s[0]] = s[0].indexOf("语言(母语)")===0 ? 0 : s[1]; });
  return {
    id:uid(), name:name||"新调查员", concept:"", occupation:"", age:30,
    attributes:{str:60,con:60,siz:60,dex:60,app:50,int:60,pow:50,edu:60,luck:50},
    skills:sk, growth:{}, weapons:[{id:uid(), name:"徒手", expr:"1d3", dbMode:"full"}],
    hp:{cur:null}, mp:{cur:null}, san:{cur:null}, luck:{cur:null}, mov:8,
    sanDayLoss:0, sanDayStart:null, sanDayNum:null,
    status:{tempInsane:false, indInsane:false, seriousWound:false, dead:false, notes:""},
    items:"", phobias:""
  };
}
function derived(inv){ return R.derived(inv, houseRules()); }
function ensureCur(inv){
  if(!inv.attributes || typeof inv.attributes !== "object") inv.attributes = { str:50,con:50,siz:50,dex:50,app:50,int:50,pow:50,edu:50,luck:50 };
  if(!inv.hp || typeof inv.hp !== "object") inv.hp = {};
  if(!inv.mp || typeof inv.mp !== "object") inv.mp = {};
  if(!inv.san || typeof inv.san !== "object") inv.san = {};
  if(!inv.luck || typeof inv.luck !== "object") inv.luck = {};
  if(!inv.skills || typeof inv.skills !== "object") inv.skills = {};
  if(!inv.status || typeof inv.status !== "object") inv.status = { tempInsane:false, indefInsane:false, majorWound:false, dying:false, dead:false };
  if(inv.age == null) inv.age = 30;
  /* 幸运与力量同级、是基础属性：老卡没有该字段时用它原来的值补上 */
  if(inv.attributes.luck==null) inv.attributes.luck = (inv.luck && inv.luck.cur!=null) ? clamp(+inv.luck.cur,0,99) : 50;
  var dv = derived(inv);
  if(inv.hp.cur==null||inv.hp.cur>dv.hpMax) inv.hp.cur = dv.hpMax;
  if(inv.mp.cur==null||inv.mp.cur>dv.mpMax) inv.mp.cur = dv.mpMax;
  if(inv.luck.cur==null||inv.luck.cur>dv.luckMax) inv.luck.cur = dv.luckMax;
  if(inv.san.cur==null) inv.san.cur = dv.sanInit;
  if(!inv.growth || typeof inv.growth !== "object") inv.growth = {};
  if(!Array.isArray(inv.weapons)) inv.weapons = [];
  if(inv.sanDayLoss == null) inv.sanDayLoss = 0;
  if(inv.sanDayStart == null) inv.sanDayStart = inv.san.cur;
  /* 闪避是技能，不是派生值：缺这一行时先按 敏捷/2 填个初值，之后完全由玩家自己改 */
  if(inv.skills["闪避 (Dodge)"]==null) inv.skills["闪避 (Dodge)"] = Math.floor(+inv.attributes.dex/2)||0;
}
function curClockDay(){ return clockOn() ? (Math.floor(clock().t / 1440) + 1) : 1; }
function trackDailySanLoss(inv, deduct, beforeSan){
  if (!inv || !(deduct > 0)) return { indef: false, dayLoss: 0, threshold: 0 };
  var day = curClockDay();
  if (inv.sanDayNum !== day) {
    inv.sanDayNum = day;
    inv.sanDayStart = beforeSan;
    inv.sanDayLoss = 0;
  }
  if (inv.sanDayStart == null || inv.sanDayStart <= 0) inv.sanDayStart = beforeSan;
  inv.sanDayLoss = (+inv.sanDayLoss || 0) + deduct;
  var threshold = Math.max(1, Math.floor(inv.sanDayStart / 5));
  var indef = inv.sanDayLoss >= threshold;
  return { indef: indef, dayLoss: inv.sanDayLoss, threshold: threshold };
}
/* SAN 初始值 = POW：SAN 还停在改动前的 POW（即没被跑团扣过）时，改意志带着它一起走 */
function sanFollowPow(inv, oldPow){ if(+inv.san.cur === oldPow) inv.san.cur = +inv.attributes.pow; }
/* 幸运是基础属性，inv.luck.cur 是“还剩多少”：没花过就跟着基础值走 */
function luckFollowBase(inv, oldBase){ if(+inv.luck.cur === oldBase) inv.luck.cur = +inv.attributes.luck; }

/* ---------- persistence ---------- */
function save(){ var txt=null; try{ txt=JSON.stringify(state); localStorage.setItem(campKey(CUR.slug), txt); if(CUR){ CUR.updated=Date.now(); CUR.logN=state.log?state.log.length:0; writeCampaignIndex(); } }catch(e){ flashChip("存档失败(禁用存储?)",true);} bkAuto(txt); if(typeof scheduleCloudBackup==="function") scheduleCloudBackup(); }

/* ---------- log ---------- */
/* 署名规则：联机时按房间身份，未联机时按本机模式。KP 端一切发言统一署名「KP」，PL 端署名他操控的调查员。 */
function myOwnInvList(){ return state.investigators.filter(isOwnInv); }
/* 一个 PL 在一个团本里只有一张自己的卡，卡 id 记在 state.myInvId。
   归属认准这个 id，不认连接身份：换标签页、重启浏览器、KP 把卡回显过来都还是“我那张”，不会被当成队友。
   空 owner 是备团期建的卡；老存档没有 myInvId 时按 owner 认领一次。 */
function isOwnInv(inv){
  if (!inv || MODE === "ob") return false;   /* 观察者不认领卡片：本机这份永远是下发的只读副本 */
  if (state.myInvId) return inv.id === state.myInvId;
  return !inv.owner || inv.owner === NET.id;
}
function myInv(){ return myOwnInvList()[0] || null; }
/* 玩家这一端「代表我自己」的那张卡：优先本团上阵的，其次本机第一张。检定指令和广播弹窗都认这一张 */
function plMainInv(){ var ml = myOwnInvList(); return ml.filter(function (i) { return i.onstage; })[0] || ml[0] || myInv() || null; }
/* 本机自留的卡（包括老存档里没登记进 myInvId 的多余卡）：不是从 KP 快照下来的队友副本 */
function isLocalInv(inv){ return !!inv && canAct() && (isOwnInv(inv) || !inv.owner || inv.owner === NET.id); }
/* 一次性迁移：把本机已有、尚未登记的卡认成本团自己的卡（优先已提交上阵的那张） */
function adoptMyInv() {
  if (isKpSide() || !canAct()) return;
  if (state.myInvId && findInv(state.myInvId)) return;
  state.myInvId = "";
  var local = state.investigators.filter(function (i) { return !i.owner || i.owner === NET.id; });
  var pick = local.filter(function (i) { return i.onstage; })[0] || local[0] || null;
  if (pick) { state.myInvId = pick.id; pick.owner = NET.id; }
}
/* 发言署名：当前卡 → 本团上阵的卡 → 自己的第一张卡 → 联机显示名（卡死了就在署名后面带「（已死亡）」） */
function plSpeaker(){
  var act = activeInv();
  if (act && isOwnInv(act)) return invPlain(act);
  var on = myOwnInvList().filter(function (i) { return i.onstage; })[0];
  if (on && on.name) return invPlain(on);
  var mine = myOwnInvList()[0];
  return (mine && invPlain(mine)) || (NET.name || "").trim() || (MODE === "ob" ? "观察者" : "PL");
}
function whoSign(speaker){
  var asKp = NET.online ? (NET.role === "kp") : (MODE === "kp");
  if (asKp) return "KP";
  return (speaker || "").trim() || plSpeaker();
}
/* 场外聊天的署名走另一套：本机自设的用户名（localStorage 全局键，所有团本通用），没设则按身份给默认名 */
function roleTag(r){ return r === "kp" ? "KP" : (r === "ob" ? "OB" : "PL"); }
function chatNameDefault(){
  var asKp = NET.online ? (NET.role === "kp") : (MODE === "kp");
  return asKp ? "守密人" : (MODE === "ob" ? "观察者" : "调查员");
}
function chatName(){
  var v = ""; try { v = (localStorage.getItem(LS_CHATNAME) || "").trim(); } catch (e) {}
  return v || chatNameDefault();
}
/* PL 在聊天名字后面注明他这一局操控的调查员：以发送那一刻的卡为准，随消息一起上行，KP 端不注明 */
function chatInvTag(){
  var asKp = NET.online ? (NET.role === "kp") : (MODE === "kp");
  if (asKp) return "";
  var act = activeInv();
  if (act && isOwnInv(act)) return invPlain(act) || "";
  var mine = myOwnInvList();
  var on = mine.filter(function (i) { return i.onstage; })[0];
  if (on && on.name) return invPlain(on);
  return (mine[0] && invPlain(mine[0])) || "";
}
function logAdd(kind, text, refs, imgs, speaker){
  var t = new Date();
  var e={t:pad2(t.getHours())+":"+pad2(t.getMinutes())+":"+pad2(t.getSeconds()), kind:kind, text:text, id:uid()};
  /* 团内时钟开着才打这一列：时钟关着或这条早于开时钟，就没有 vt，读的地方一律留空 */
  if(clockOn()){ e.vt = clock().t; var vl = vtLocName(refs); if(vl) e.vl = vl; }
  if(refs && refs.length) e.refs = refs.slice();
  if(imgs && imgs.length) e.imgs = imgs.slice();
  e.by = NET.id; e.byName = whoSign(speaker);
  state.log.unshift(e);
  if(state.log.length>5000) state.log.length = 5000;
  return e;
}

/* ---------- helpers for UI ---------- */
function $(id){ return document.getElementById(id); }
function esc(s){ return (s==null?"":String(s)).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];}); }
function activeInv(){ var i = state.investigators.filter(function(x){return x.id===state.active;})[0]; return i||null; }
var _toastTimer = null;
function flashChip(msg, err) {
  var c = $("storageChip"); if (!c) return;
  c.textContent = msg;
  c.classList.toggle("err", !!err);
  c.classList.add("show");
  if (_toastTimer) clearTimeout(_toastTimer);
  _toastTimer = setTimeout(function () {
    c.classList.remove("show");
    _toastTimer = null;
  }, err ? 2800 : 2100);
}
/* ---------- 站内对话框：样式跟着控制台走，取代浏览器原生 alert / confirm / prompt ----------
   ui.tell(msg, opts)   -> Promise            只告知
   ui.ask(msg, opts)    -> Promise<boolean>    要用户点头；opts.danger 用于不可逆操作（红按钮）
   ui.input(msg, opts)  -> Promise<string|null> 取值，取消时 null（与原生 prompt 一致）
   opts: {title, icon, ok, cancel, danger, tip, value, placeholder}；Enter=主按钮，Esc=取消，点遮罩空白=取消。
   原生弹窗是同步阻塞的，这里做不到，所以调用方一律写成 ui.ask(...).then(...)，按钮点完后的动作放进 then。 */
var ui = (function () {
  var queue = [], cur = null, prevFocus = null;
  function mk(label, cls, isAccept) {
    var b = document.createElement("button"); b.type = "button"; b.textContent = label;
    if (cls) b.className = cls;
    b.onclick = isAccept ? accept : cancel;
    $("uiqFoot").appendChild(b); return b;
  }
  function paint(item) {
    var o = item.o, ft = $("uiqFoot"), inp = $("uiqInput"), wrap = $("uiqInWrap"), body = $("uiqBody");
    $("uiqBox").className = "uiq" + (o.danger && o.mode !== "tell" ? " danger" : "");
    $("uiqIco").textContent = o.icon || (o.mode === "input" ? "✎" : o.danger ? "⚠" : o.mode === "tell" ? "🕯" : "❓");
    $("uiqTitle").textContent = o.title || (o.mode === "input" ? "请输入" : o.mode === "ask" ? "请确认" : "提示");
    body.textContent = o.msg == null ? "" : String(o.msg);
    if (o.tip) { var s = document.createElement("span"); s.className = "uiq-tip"; s.textContent = o.tip; body.appendChild(s); }
    if (o.mode === "input") { wrap.style.display = ""; inp.value = o.value == null ? "" : String(o.value); inp.placeholder = o.placeholder || ""; }
    else wrap.style.display = "none";
    ft.innerHTML = "";
    if (o.mode === "choose" && Array.isArray(o.choices)) {
      var firstBtn = null;
      o.choices.forEach(function (ch) {
        var b = document.createElement("button"); b.type = "button"; b.textContent = ch.label;
        if (ch.cls) b.className = ch.cls;
        b.onclick = function () { done(ch.value); };
        ft.appendChild(b);
        if (ch.primary || !firstBtn) firstBtn = b;
      });
      prevFocus = document.activeElement;
      if (firstBtn) firstBtn.focus();
      return;
    }
    if (o.mode !== "tell") mk(o.cancel || "取消", "ghost", false);
    var prim = mk(o.ok || (o.mode === "tell" ? "知道了" : "确定"), o.danger ? "danger" : "", true);
    prevFocus = document.activeElement;
    if (o.mode === "input") { inp.focus(); inp.select(); } else prim.focus();
  }
  function done(val) {
    var it = cur; cur = null;
    $("uiqMask").classList.remove("open");
    if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) {} }
    prevFocus = null;
    it.res(val);
    next();
  }
  function next() { if (cur || !queue.length) return; cur = queue.shift(); paint(cur); $("uiqMask").classList.add("open"); }
  function accept() { if (!cur) return; var m = cur.o.mode; done(m === "input" ? $("uiqInput").value : m === "ask" ? true : m === "choose" ? null : undefined); }
  function cancel() { if (!cur) return; var m = cur.o.mode; done(m === "input" || m === "choose" ? null : m === "ask" ? false : undefined); }
  $("uiqMask").addEventListener("mousedown", function (e) {
    if (e.target !== $("uiqMask") || !cur) return;
    if (cur.o.mode === "tell") accept(); else cancel();
  });
  $("uiqMask").addEventListener("keydown", function (e) {
    if (!cur) return;
    if (e.key === "Enter") { if (e.target && e.target.tagName === "BUTTON") return; e.preventDefault(); accept(); }
    else if (e.key === "Escape") { e.preventDefault(); if (cur.o.mode === "tell") accept(); else cancel(); }
  });
  function open(mode, msg, o) {
    o = o || {}; o.mode = mode; o.msg = msg;
    return new Promise(function (res) { queue.push({ o: o, res: res }); next(); });
  }
  return { tell: function (m, o) { return open("tell", m, o); },
           ask: function (m, o) { return open("ask", m, o); },
           input: function (m, o) { return open("input", m, o); },
           choose: function (m, o) { return open("choose", m, o); },
           get pending() { return queue.length + (cur ? 1 : 0); } };
})();
/* ---------- 本团上阵 ----------
   一个 PL 在一个团本里只有一张自己的卡，点了「提交本团上阵」就把它交给 KP。
   KP 端因此收不到没人跑的卡；没提交时卡留在 PL 本机，KP 看不见也改不了。 */
function isKpSide(){ return NET.online ? (NET.role === "kp") : (MODE === "kp"); }
function onstageInvs(){ return myOwnInvList().filter(function (i) { return i.onstage; }); }
/* ---- 本团花名册 ----
   KP 端自己不建卡：他看到的调查员只有 PL 提交上来的那些。离线时备团期一张都没有，
   开团后保留开团那一刻在册的卡；PL 端则是本机全部卡（自己那张 + 队友的副本）。 */
function kpRoster() {
  if (NET.online) return state.investigators.filter(function (i) { return !!i.owner && i.owner !== NET.id; });
  return state.running ? state.investigators.slice() : [];
}
function roster() { return isKpSide() ? kpRoster() : state.investigators; }
/* 当前操作对象必须落在花名册里，否则检定、掉血会打到一张页面上根本看不见的卡 */
function syncRosterActive() {
  var list = roster();
  if (state.active && list.some(function (i) { return i.id === state.active; })) return;
  state.active = list.length ? list[0].id : null;
}

/* ============================================================
   APP object
   ============================================================ */
var app = {};
window.app = app;
// hidden debug hook (local tool): lets scripts inspect/drive internal state
window.__coc = { get state(){return state;}, get CUR(){return CUR;}, get NET(){return NET;}, get MODE(){return MODE;}, get PKG(){return PKG;}, get ui(){return ui;}, get BC_PUB(){return BC_PUB;}, uid:uid, logAdd:logAdd, save:save, renderAll:renderAll, switchTab:switchTab, viewSig:viewSig, redactView:redactView, applySnap:applySnap, clock:clock, clockOn:clockOn, clockText:clockText, clockParse:clockParse, vtLabel:vtLabel, ckSig:ckSig, get LF(){return LF;}, lfFilter:lfFilter, lfActive:lfActive, lfTerms:lfTerms, renderLf:renderLf, get MOD(){return MOD;}, get MODSEL(){return MODSEL;}, modSelScan:modSelScan, modSelNorm:modSelNorm, modShortTitle:modShortTitle, modSelPara:modSelPara, modSelHeadline:modSelHeadline, get LOCFocus(){return LOCFocus;},
bcPending:bcPending, bcView:bcView, bcStart:bcStart, bcClose:bcClose, bcClear:bcClear, bcPool:bcPool, checkOptsFor:checkOptsFor, handleEvent:handleEvent,
buildPlProfileBundle:function(){return buildPlProfileBundle();}, applyPlProfileBundle:function(b){return applyPlProfileBundle(b);}, plWasRebound:function(p){return plWasRebound(p);} };

/* ---- tabs ---- */
function curTab(){ var t = document.querySelector(".tab.active"); return t ? t.dataset.view : ""; }
function switchTab(name){
  /* 「剧本 · 线索 · NPC」和「日志 · 存档」只挂在守密人那一端：标签藏了还不够，程序化跳页也一并挡在门外 */
  if ((name === "scenario" || name === "log") && !isKpSide()) { flashChip("这一页只有守密人端有入口", true); return; }
  /* 检定广播没交：玩家这一端先在弹窗里掷完，期间不许切页。
     聊天 / 笔记 / 团本原文都是浮窗，不经过这里，照常能用。 */
  if (name && name !== curTab() && bcPending()) { flashChip("检定广播还没掷：先在弹窗里选一项", true); return; }
  document.querySelectorAll(".tab").forEach(function(t){ t.classList.toggle("active", t.dataset.view===name); });
  document.querySelectorAll(".view").forEach(function(v){ v.classList.toggle("active", v.id==="view-"+name); });
  /* 剧本与地图两屏要更宽的画布，只有它们激活时放宽 main */
  document.body.classList.toggle("tab-scenario", name==="scenario");
  document.body.classList.toggle("tab-map", name==="map");
  if (name === "map" && typeof renderMapView === "function") {
    renderMapView(true);
  }
}
function bindTabs(){ document.querySelectorAll(".tab").forEach(function(t){ t.onclick=function(){ switchTab(t.dataset.view); }; }); }

/* ---- investigator selects ---- */
function fillInvestigatorSelects(){
  ["dcInvestigator","sanInvestigator"].forEach(function(id){
    var sel = $(id); if(!sel) return;
    var cur = sel.value;
    sel.innerHTML = roster().map(function(x){ return '<option value="'+x.id+'">'+invLabel(x)+'</option>'; }).join("")
      || '<option value="">（本团还没有调查员）</option>';
    if(state.active) sel.value = state.active;
    else if(cur) sel.value = cur;
  });
}

/* ---- KP 的鉴定对象只有 NPC ----
   KP 不给调查员掷检定（调查员的理智 / 幸运 / 状态由他在「理智」页落账），这一栏只鉴定 NPC 的数值与技能。
   候选沿用同一套「已公开排前面 + ·未公开标注」；选未公开的 NPC 照掷（幕后的动作），
   但写进跑团记录的那句不能把他的名字泄露给玩家。 */
function npcIsPublic(n){ var hit = findIn(pickProj(null).n, (n && n.id) || ""); return !!(hit && hit.pub); }
/* ---- NPC 的隐藏身份：和「（已死亡）」一个路子，只加在展示与落日志的那一刻，n.name 本身永远干净。
        n.hrole 可以留空；n.hpub 这一个开关独立于「他在哪个地点公开」，默认不公开。
        公开后凡出现他名字的地方都在后面带一个括号后缀；没公开时这份文本连下发都不下发。 ---- */
function npcHrole(x){ var s = (x && x.hpub) ? String(x.hrole || "").trim() : ""; return s ? "（" + s + "）" : ""; }
function npcHtag(x){ var s = npcHrole(x); return s ? esc(s) : ""; }
function npcPlain(x){ return x ? ((x.name || "（无名 NPC）") + npcHrole(x)) : ""; }
function npcLogName(n){ return npcIsPublic(n) ? "NPC " + esc(n.name || "（无名 NPC）") + npcHtag(n) : "未知NPC"; }
function fillNpcCheckSelect(){
  var sel = $("dcNpc"); if(!sel || !isKpSide()) return;
  var keep = sel.value;
  var npcs = pickProj(null).n.slice().sort(function(a,b){ return (b.pub?1:0)-(a.pub?1:0); });
  sel.innerHTML = npcs.map(function(n){ return '<option value="'+n.id+'">'+esc(n.name||"（无名 NPC）")+npcHtag(n)+(n.pub?"":" ·未公开")+'</option>'; }).join("")
    || '<option value="">（剧本里还没有 NPC）</option>';
  if(findIn(npcs, keep)) sel.value = keep;
}
function dcCheckNpc(){ return isKpSide() ? (findIn((state.scenario||{}).npcs||[], ($("dcNpc")||{}).value||"") || null) : null; }

/* ---- skill select in dice ---- */
/* 目标值跟着“当前选中的那一项”走：一打开就带入默认技能自己的数值，不再停在占位的 50。
   手填覆盖过的值不冲掉；同一技能改了数值而目标值还是上次自动带进来的那个，就跟着刷新。 */
var dcAutoKey = null, dcAutoVal = NaN;
function syncTargetFromSkill(force){
  var sel = $("dcSkill"), t = $("dcTarget"); if(!sel || !t) return;
  var v = String(sel.value || ""); if(v.indexOf("|") < 0) return;
  var key = v.split("|")[0], num = parseFloat(v.split("|")[1]);
  if(!isFinite(num)) return;
  if(force || key !== dcAutoKey || !isFinite(dcAutoVal) || +t.value === dcAutoVal){ t.value = num; dcAutoVal = num; }
  dcAutoKey = key;
}
/* 一张卡可掷的全部检定项：理智/幸运/灵感/知识 + 每个属性 + 技能表每一行。
   检定面板的下拉、对话里的 .ra 指令、KP 广播里给玩家看的候选都从这里来，三处永远一致。 */
function checkOptsFor(inv){
  if(!inv) return [];
  var dv = derived(inv);
  var opts = [];
  opts.push({k:"__san",v:"SAN 理智",num:inv.san.cur,alias:"san 理智 理智检定 sanity"});
  opts.push({k:"__luck",v:"幸运",num:inv.luck.cur,alias:"luck 幸运 当前幸运"});
  opts.push({k:"__idea",v:"灵感 (同智力)",num:dv.idea,alias:"idea 灵感 int 智力"});
  opts.push({k:"__know",v:"知识 (EDU/5)",num:dv.know,alias:"know 知识 edu 教育"});
  Object.keys(inv.attributes).forEach(function(a){ if(a==="luck") return; var nm=CORE_ATTRS.filter(function(c){return c[0]===a;})[0]; opts.push({k:"attr:"+a,v:"属性 "+(nm?nm[1]:a),num:inv.attributes[a],alias:a+" "+(nm?nm[1]:"")}); });
  Object.keys(inv.skills).forEach(function(s){ opts.push({k:"skill:"+s,v:s,num:inv.skills[s]}); });
  return opts;
}
function fillSkillSelect(){
  var sel = $("dcSkill"); if(!sel) return;
  var keep = String(sel.value||"").split("|")[0];
  if(isKpSide()){
    /* 列的是所选 NPC 预填的检定（技能名 + 数值，只有你看得见）；没预填就留空，目标值自己填 */
    var n = dcCheckNpc(), ck = n ? npcChecks(n) : [];
    sel.innerHTML = ck.length ? ck.map(function(c){ return '<option value="npck:'+c.id+'|'+npcCheckVal(c)+'">'+esc(npcCheckLabel(c))+' ('+npcCheckVal(c)+'%)</option>'; }).join("")
      : '<option value="">'+(n?"（这个 NPC 还没预填检定 · 目标值手填）":"—")+'</option>';
    if(keep){ for(var i=0;i<sel.options.length;i++){ if(String(sel.options[i].value).split("|")[0]===keep){ sel.selectedIndex=i; break; } } }
    syncTargetFromSkill(); syncSanInline(); return;
  }
  var inv = state.investigators.filter(function(x){return x.id===$("dcInvestigator").value;})[0];
  if(!inv){ sel.innerHTML='<option value="">—</option>'; return; }
  var opts = checkOptsFor(inv);
  sel.innerHTML = opts.map(function(o){ return '<option value="'+esc(o.k)+'|'+o.num+'">'+esc(o.v)+' ('+o.num+'%)</option>'; }).join("");
  /* 数值变了要重刷列表，但别把用户刚选的那一项顶掉（目标值跟着当前选中那一项的数值走） */
  if(keep){ for(var i=0;i<sel.options.length;i++){ if(String(sel.options[i].value).split("|")[0]===keep){ sel.selectedIndex=i; break; } } }
  syncTargetFromSkill(); syncSanInline();
}

/* ---- dice: skill roll ---- */
var dcBp = "normal";
function syncSanInline(){ var se=$("dcSkill"), box=$("sanInline"); if(!se||!box) return; var v=se.value||""; box.style.display = (v.indexOf("__san|")===0) ? "flex" : "none"; }
app.setBp = function(el){ dcBp = el.dataset.bp; document.querySelectorAll("[data-bp]").forEach(function(c){ c.classList.toggle("on", c===el); }); };
/* 检定核心：掷骰 + 判级 + 落共享日志 + 理智结算，只认传进来的数据，不读检定面板。
   面板、「.ra/.rb/.rp/.rc/.sc」快捷指令、KP 的检定广播都走这里，三处出目与文案完全一致。
   o = {inv, npc, base, mod, bp, push, desc, label, san, sanSucc, sanFail}；base 为空返回 null。 */
function rollCheck(o) {
  if (!canAct()) { obBlock(); return null; }
  o = o || {};
  var base = +o.base, mod = (+o.mod) || 0;
  if (!base) return null;
  var bp = o.bp || "normal", push = !!o.push;
  var target = clamp((base || 0) + mod, 1, 99);
  var r = rollPercentile(bp);
  var j = judge(target, r.val);
  var modTxt = mod ? ("修正" + (mod > 0 ? "+" : "") + mod + "：" + base + "→" + target) : "";
  var desc = String(o.desc || "").trim();
  var label = String(o.label || "");
  var bpTxt = bp === "bonus" ? "（1奖励骰）" : bp === "bonus2" ? "（2奖励骰）" : bp === "penalty" ? "（1惩罚骰）" : bp === "penalty2" ? "（2惩罚骰）" : "";
  /* 一行里各段用单个空格隔开：主语 → 检定 → 修正 → 项目 → 备注 → 掷 出目/目标 判级 */
  var line = [o.npc ? npcLogName(o.npc) : (o.inv ? invLabel(o.inv) : "—"), "检定", modTxt, label ? esc(label) : "", desc ? ("· " + esc(desc)) : "",
    "掷 " + r.val + "/" + target + " " + j.label + (push ? "（孤注一掷）" : "") + bpTxt].filter(Boolean).join(" ");
  logAdd("dice", line, null, null, o.inv && o.inv.name);
  /* 技能检定成功时自动勾选技能成长勾 ✓（若开启「检定失败也打成长勾」村规，失败也会打勾） */
  var hrNow = houseRules();
  var shouldMarkGrowth = j.rank >= 2 || (hrNow.growthOnFail && j.rank < 2);
  if (o.inv && o.skillKey && shouldMarkGrowth && o.inv.skills && o.inv.skills[o.skillKey] != null) {
    o.inv.growth = o.inv.growth || {};
    if (!o.inv.growth[o.skillKey]) {
      o.inv.growth[o.skillKey] = true;
      flashChip("已为「" + o.skillKey + "」打上成长勾 ✓" + (j.rank < 2 ? "（失败成长村规）" : ""));
    }
  }
  if (window.COC_AUDIO && !window.COC_AUDIO.muted) window.COC_AUDIO.playBuiltin("dice");
  /* 还没公开的 NPC：记录里只留「未知NPC」，真名不进日志正文、不进导出，玩家也就猜不到是谁在掷 */
  if (o.npc && !npcIsPublic(o.npc)) flashChip("「" + npcPlain(o.npc) + "」还没公开：这条记录与导出日志里都只写「未知NPC」", true);
  var sanCtx = null;
  if (o.inv && o.san) {
    var sSuccExpr = (String(o.sanSucc == null ? "" : o.sanSucc).trim() || "1");
    var sFailExpr = (String(o.sanFail == null ? "" : o.sanFail).trim() || "1d6");
    var sLoss = rollLoss(sSuccExpr, sFailExpr);
    var sPass = j.level !== "fail" && j.level !== "fumble";
    var sCritZero = !!(j.crit && hrNow.critZeroSan);
    var sDeduct = sCritZero ? 0 : (sPass ? sLoss.succ : sLoss.fail);
    var sBefore = o.inv.san.cur;
    o.inv.san.cur = clamp(sBefore - sDeduct, 0, 99);
    var daily = trackDailySanLoss(o.inv, sDeduct, sBefore);
    logAdd("san", invLabel(o.inv) + " SAN 检定 " + r.val + "/" + target + " → " + (sCritZero ? "大成功（村规免扣理智）" : (sPass ? "成功" : "失败")) + "，扣 " + sDeduct + "，SAN " + sBefore + " → " + o.inv.san.cur);
    if (o.inv.san.cur <= 0) logShow(invLabel(o.inv) + " 理智归 0，陷入永久疯狂！");
    else if (sDeduct >= 5) logShow(invLabel(o.inv) + " 单次掉 SAN " + sDeduct + "（≥5），触发临时疯狂判定！可在「SAN·状态」点疯狂助手掷症状。");
    if (daily.indef && o.inv.san.cur > 0) logShow(invLabel(o.inv) + " 单日累计掉 SAN " + daily.dayLoss + "（≥ 今日初始 1/5 即 " + daily.threshold + "），触发不定性疯狂！");
    if (window.COC_AUDIO && !window.COC_AUDIO.muted && sDeduct >= 5) window.COC_AUDIO.playBuiltin("san");
    sanCtx = { before: sBefore, after: o.inv.san.cur, deduct: sDeduct, pass: sPass, succ: sLoss.succ, fail: sLoss.fail, succExpr: sSuccExpr, failExpr: sFailExpr, succDetail: sLoss.succDetail, failDetail: sLoss.failDetail };
    renderSanPanel(); renderChars(); fillSkillSelect();
  }
  lastCheck = { invId: o.inv ? o.inv.id : null, roll: r.val, target: target, base: base, mod: mod, label: label, desc: desc, push: push, bp: bp, level: j.level, san: sanCtx, burned: false };
  renderBurnUi();
  save(); renderPool(); publishNow();
  return { roll: r, j: j, base: base, mod: mod, target: target, bp: bp, push: push, line: line, san: sanCtx };
}
app.rollSkill = function(){
  var npc = dcCheckNpc();
  if(isKpSide() && !npc){ flashChip("先在「鉴定 NPC」里选一个 NPC：KP 不给调查员掷检定", true); return; }
  var inv = npc ? null : state.investigators.filter(function(x){return x.id===$("dcInvestigator").value;})[0];
  var base = +$("dcTarget").value;
  var mod = (+($("dcMod") ? $("dcMod").value : 0)) || 0;
  var push = $("dcPush").checked;
  var sel = $("dcSkill"); var opt = (sel && sel.value && sel.selectedIndex>=0) ? sel.options[sel.selectedIndex] : null;
  var skillLabel = opt ? String(opt.text).replace(/\s*\([^)]*\)\s*$/,"").trim() : "";
  var optVal = opt ? String(opt.value || "") : "";
  var skillKey = optVal.indexOf("skill:") === 0 ? optVal.split("|")[0].slice(6) : "";
  var res = rollCheck({inv:inv, npc:npc, base:base, mod:mod, bp:dcBp, push:push,
    desc:($("dcDesc").value||"").trim(), label:skillLabel, skillKey:skillKey,
    san:!!(opt && optVal.indexOf("__san|")===0),
    sanSucc:($("dcSanSucc")||{}).value, sanFail:($("dcSanFail")||{}).value});
  if(!res){ $("dcResult").textContent="请设目标值"; return; }
  var r = res.roll, j = res.j, target = res.target;
  $("dcResult").textContent = r.val + " / " + target + (mod?("（"+base+(mod>0?"+":"")+mod+"）"):"");
  var v = $("dcVerdict"); v.style.display="block"; v.className = "verdict "+j.cls;
  v.textContent = j.label;
  var isBon = dcBp === "bonus" || dcBp === "bonus2";
  var tensDesc = dcBp==="normal"? ("十位="+r.tens[0]) : ("十位骰 "+r.tens.join(" & ")+" → 取"+(isBon?"小":"大"));
  $("dcBreak").textContent = "个体骰 "+r.unit+"，"+tensDesc+"。阈值：极难≤"+j.extreme+" 困难≤"+j.hard+" 成功≤"+target+"（"+(j.mode==="7e"?"7e标准":"简化房规")+"）。"+(mod?(" 修正"+(mod>0?"+":"")+mod+"："+base+"→"+target+"。"):"")+(push?" [孤注一掷]":"");
  if(res.san){
    var sc = res.san;
    v.textContent = j.label + " · SAN " + sc.before + " → " + sc.after + "（−" + sc.deduct + "）";
    $("dcBreak").textContent += " SanCheck（成功 " + sc.succExpr + " / 失败 " + sc.failExpr + "）：成功扣 " + sc.succ + "(" + sc.succDetail + ")，失败扣 " + sc.fail + "(" + sc.failDetail + ")；本次" + (sc.pass ? "成功" : "失败") + "扣 " + sc.deduct + "，SAN " + sc.before + " → " + sc.after + "。";
  }
};
/* ---- 燃运：用幸运点数抵扣失败差值 ---- */
var lastCheck = null;
function burnNeed(){ return lastCheck ? Math.max(0, lastCheck.roll - lastCheck.target) : 0; }
function burnInv(){ return lastCheck && lastCheck.invId ? state.investigators.filter(function(x){ return x.id === lastCheck.invId; })[0] : null; }
function burnAllowed(inv){ return MODE === "kp" || !state.running || !!(inv.owner && inv.owner === NET.id); }
function burnRuleBlockReason(chk) {
  if (!chk) return "";
  var hr = houseRules();
  if (chk.san && !hr.burnSan) return "当前本团未开启「燃运可改判 SanCheck」村规（按 7e 原版禁止对理智检定燃运）";
  if (chk.level === "fumble" && !hr.burnFumble) return "当前本团未开启「燃运可救大失败」村规（按 7e 原版大失败不可燃运）";
  return "";
}
function renderBurnUi(){
  var btn = $("dcBurn"), hint = $("dcBurnHint"); if(!btn || !hint) return;
  var inv = burnInv();
  if(!(lastCheck && inv && !lastCheck.burned && lastCheck.roll > lastCheck.target)){ btn.style.display = "none"; hint.style.display = "none"; return; }
  var need = burnNeed();
  var blockReason = burnRuleBlockReason(lastCheck);
  btn.style.display = ""; btn.textContent = "🔥 燃运 −" + need + " 幸运 → 改为成功";
  btn.disabled = !!blockReason || inv.luck.cur < need || !burnAllowed(inv);
  hint.style.display = "";
  hint.textContent = blockReason
    ? ("⛔ " + blockReason)
    : ("出目 " + lastCheck.roll + " 超目标 " + lastCheck.target + " 共 " + need + " 点：点「燃运」扣 " + invPlain(inv) + " 幸运 " + need + " 点（当前 " + inv.luck.cur + "），这次检定按成功结算。" + (lastCheck.san ? "SAN 检定改判成功后按“成功扣理智”（" + lastCheck.san.succ + "）重新结算理智。" : "") + (inv.luck.cur < need ? "（幸运不足，还差 " + (need - inv.luck.cur) + " 点）" : ""));
}
app.burnLuck = function(){
  if (!canAct()) { obBlock(); return; }
  if(!lastCheck){ flashChip("先掷一次检定，燃运只针对刚掷出的失败", true); return; }
  var blockReason = burnRuleBlockReason(lastCheck);
  if (blockReason) { flashChip(blockReason, true); return; }
  var inv = burnInv(); if(!inv){ flashChip("上次检定的调查员已不在卡池", true); return; }
  if(lastCheck.burned){ flashChip("这次检定已经燃过运了", true); return; }
  if(lastCheck.roll <= lastCheck.target){ flashChip("这次检定本来就成功，无需燃运", true); return; }
  if(!burnAllowed(inv)){ flashChip("跑团中这张卡的幸运由 KP 落账：请让 KP 燃运", true); return; }
  var need = burnNeed();
  if(inv.luck.cur < need){ flashChip("幸运不足：需 " + need + " 点，" + invPlain(inv) + " 只剩 " + inv.luck.cur + " 点", true); return; }
  ui.ask(invPlain(inv) + " 扣幸运 " + need + " 点（" + inv.luck.cur + " → " + (inv.luck.cur - need) + "），把 " + lastCheck.roll + "/" + lastCheck.target + " 判为成功？",
    { title:"燃运", icon:"🔥", ok:"燃运" }).then(function(yes){
    if(!yes) return;
    var lb = inv.luck.cur, la = lb - need;
    inv.luck.cur = la;
    lastCheck.burned = true; lastCheck.level = "success";
    var sanTxt = "";
    if(lastCheck.san){
      var sc = lastCheck.san, now = inv.san.cur, na = clamp(sc.before - sc.succ, 0, 99);
      inv.san.cur = na;
      sanTxt = "SAN 改判成功：理智按“成功扣 " + sc.succ + "”结算为 " + sc.before + "→" + na + "（原按失败扣 " + sc.fail + "，" + now + "）。";
      logAdd("san", invLabel(inv) + " SanCheck 燃运改判成功：SAN " + sc.before + " → " + na + "（−" + sc.succ + "，原 −" + sc.fail + "）");
    }
    logAdd("burn", invLabel(inv) + " 燃运：扣幸运 " + need + "（" + lb + " → " + la + "），" + (lastCheck.label ? esc(lastCheck.label) + " " : "") + "检定 " + lastCheck.roll + "/" + lastCheck.target + " 由失败改为成功" + (sanTxt ? "；" + sanTxt : ""));
    var v = $("dcVerdict");
    if(v){ v.style.display = "block"; v.className = "verdict v-success"; v.textContent = "燃运抵扣 → 成功" + (lastCheck.san ? " · SAN " + inv.san.cur : ""); }
    var bk = $("dcBreak");
    if(bk) bk.textContent += " 燃运：扣幸运 " + need + "（" + lb + " → " + la + "），出目 " + lastCheck.roll + " 抵到目标 " + lastCheck.target + "，本次按成功结算。" + sanTxt;
    renderBurnUi(); renderSanPanel(); renderChars(); fillSkillSelect();
    save(); renderPool(); publishNow();
  });
};
app.quickRoll = function(kind){
  if (!canAct()) { obBlock(); return; }
  if(isKpSide()){ flashChip("KP 端不鉴定调查员：理智检定在「理智」页落账，检定页只鉴定 NPC", true); switchTab("san"); return; }
  var inv = activeInv(); if(!inv){ flashChip("请先选当前调查员",true); switchTab("chars"); return; }
  var dv = derived(inv), target, label;
  if(kind==="san"){ target=inv.san.cur; label="SAN 理智"; }
  else if(kind==="luck"){ target=inv.luck.cur; label="幸运"; }
  else if(kind==="idea"){ target=dv.idea; label="灵感"; }
  else if(kind==="know"){ target=dv.know; label="知识"; }
  $("dcInvestigator").value = inv.id; fillSkillSelect();
  $("dcTarget").value = target; if($("dcMod"))$("dcMod").value=0;
  // mark skill select to matching pseudo
  var sel=$("dcSkill"); for(var i=0;i<sel.options.length;i++){ if(sel.options[i].value.indexOf("__"+kind+"|")===0){ sel.selectedIndex=i; break; } }
  syncTargetFromSkill(true); syncSanInline();
  $("dcDesc").value = inv.name+" "+label+"检定";
  app.rollSkill();
};
app.setExpr = function(e){ $("cxExpr").value=e; app.rollCustom(); };
app.rollCustom = function(){
  if (!canAct()) { obBlock(); return; }
  var res = rollExpr($("cxExpr").value);
  $("cxResult").textContent = res.total;
  $("cxBreak").textContent = res.detail;
  logAdd("dice","掷 "+esc($("cxExpr").value)+" = "+res.total+"  ("+res.detail+")");
  save(); renderPool(); publishNow();
};

/* ---- damage quick (supports investigator custom weapons + proper melee/ranged DB) ---- */
var DMG_PRESETS = R.WEAPON_PRESETS;
function renderDmgQuick(){
  var host = $("dmgQuick"); if(!host) return;
  var inv = activeInv();
  var custom = (inv && Array.isArray(inv.weapons) && inv.weapons.length) ? inv.weapons : [];
  var dbTag = function (m) { return m === "full" ? "+DB" : (m === "half" ? "+½DB" : "无DB"); };
  var h = "";
  if (custom.length) {
    h += custom.map(function (w) {
      return '<button class="sm" onclick="app.rollDmg(\'' + esc(w.expr) + '\',\'' + esc(w.name) + '\',\'' + esc(w.dbMode || "none") + '\')">' +
        esc(w.name) + '<br><span class="mono" style="font-size:11px;opacity:.85">' + esc(w.expr) + ' · ' + dbTag(w.dbMode) + '</span></button>';
    }).join("");
  }
  h += DMG_PRESETS.map(function (p) {
    return '<button class="sm ghost" onclick="app.rollDmg(\'' + p.expr + '\',\'' + p.name + '\',\'' + p.dbMode + '\')">' +
      p.name + '<br><span class="dim mono">' + p.expr + ' · ' + dbTag(p.dbMode) + '</span></button>';
  }).join("");
  host.innerHTML = h;
  renderDmgTargets(true);
}
/* 伤害对象下拉：调查员 + 当前可见 NPC；未选对象不掷，掷完自动回到「无」 */
/* 伤害对象里的调查员：KP 打在册的任意一张，PL 只打自己那张（队友的卡轮不到他结算） */
function dmgInvTargets(){ return isKpSide() ? roster() : myOwnInvList(); }
function renderDmgTargets(keep){
  var sel = $("dmgTarget"); if(!sel) return;
  var cur = keep ? sel.value : "";
  var s = '<option value="">无</option>';
  /* 先攻表里的人排在最前面：选他打，伤害会直接从他自己的血条上扣掉；倒地的一律不给选 */
  var cus = cUnits().filter(function (u) { return !cuIsDown(u); });
  var inSeq = {}; cus.forEach(function (u) { inSeq[(u.k === "inv" ? "inv:" : "npc:") + u.ref] = 1; });
  var now = cuActive(cUnits());
  if (cus.length) s += '<optgroup label="战斗序列 · 打他自动扣血">' + cus.map(function (u) {
    var hp = cuHp(u), showNum = isKpSide() || u.k === "inv";
    return '<option value="cu:' + u.u + '">' + esc(cuNameOf(u)) + (showNum ? "（敏 " + (+u.dex || 0) + " · HP " + hp.cur + "/" + hp.max + "）" : "") + (u.u === now ? " ◀ 当前" : "") + '</option>';
  }).join("") + '</optgroup>';
  var invs = dmgInvTargets().filter(function (x) { return !inSeq["inv:" + x.id]; });
  if(invs.length) s += '<optgroup label="调查员">' + invs.map(function(x){ return '<option value="inv:'+x.id+'">'+invLabel(x)+'</option>'; }).join("") + '</optgroup>';
  /* 玩家端打不到还没公开 NPC；守密人这一栏留着全部，未公开的排到后面并标注，免得误伤藏在幕后的角色 */
  var npcs = pickProj(null).n.slice();
  if(!isKpSide()) npcs = npcs.filter(function(x){ return x.pub; });
  npcs = npcs.filter(function (x) { return !inSeq["npc:" + x.id]; });
  npcs.sort(function(a,b){ return (b.pub?1:0)-(a.pub?1:0); });
  if(npcs.length) s += '<optgroup label="NPC">' + npcs.map(function(n){ return '<option value="npc:'+n.id+'">'+esc(n.name||"（无名 NPC）")+npcHtag(n)+(n.pub?"":" ·未公开")+'</option>'; }).join("") + '</optgroup>';
  sel.innerHTML = s;
  if(cur) sel.value = cur;
}
function dmgTargetOf(val){
  if(!val) return null;
  var a = String(val).split(":");
  if(a[0] === "cu"){
    var u = cuBy(a[1]);
    return u ? {name:cuNameOf(u), inv:invOfUnit(u), unit:u} : null;
  }
  if(a[0] === "inv"){
    var i = state.investigators.filter(function(x){ return x.id === a[1]; })[0];
    return i ? {name:invPlain(i), inv:i} : null;
  }
  var n = (scnProj().npcs || []).filter(function(x){ return x.id === a[1]; })[0];
  return n ? {name:npcPlain(n), inv:null} : null;
}
app.rollDmg = function(expr,name,dbMode){
  if (!canAct()) { obBlock(); return; }
  var sel = $("dmgTarget");
  var val = sel ? sel.value : "";
  if(!val){ flashChip("先在「攻击对象」里选择打谁（现在是「无」）",true); if(sel) sel.focus(); return; }
  var tgt = dmgTargetOf(val);
  if(!tgt){ flashChip("该对象已失效，请重新选择",true); renderDmgTargets(false); return; }
  var inv = activeInv();
  var dbStr = inv ? derived(inv).db : "0";
  var res = R.rollWeaponDamage(expr, dbStr, dbMode || "none");
  var dbAdd = res.dbAdd;
  $("cxResult").textContent = res.total;
  $("cxExpr").value = expr; $("cxBreak").textContent = res.detail + dbAdd;
  logAdd("dice", (inv?invLabel(inv):"—") + " 对 " + esc(tgt.name) + " 造成 " + esc(name) + " 伤害：" + expr + dbAdd + " = " + res.total);
  var canEdit = (MODE === "kp") || !state.running || !!(tgt.inv && tgt.inv.owner === NET.id);
  function finish(){ if(sel) sel.value = ""; save(); renderPool(); renderCombat(); renderDmgTargets(true); publishNow(); }
  /* 打的是先攻表里的人：不再弹窗确认，掷完直接从他的血条上扣（护甲先减），调查员的血仍写回卡上 */
  if(tgt.unit){
    var tInv = invOfUnit(tgt.unit);
    var mayWrite = isKpSide() || !tInv || !state.running;
    if(!mayWrite){ flashChip("跑团中这张卡由 KP 落账：伤害已记入日志并同步"); finish(); return; }
    if(tgt.unit.k === "npc" && !isKpSide()){ flashChip("NPC 的血量只有 KP 看得见：伤害已记入日志，等他落账"); finish(); return; }
    cbApplyDamageTo(tgt.unit, res.total, inv ? invPlain(inv) : "—", name);
    finish(); return;
  }
  function applyHp(){
    var hpBefore = tgt.inv.hp.cur;
    var mw = derived(tgt.inv).majorWound;
    tgt.inv.hp.cur = clamp(hpBefore - res.total, 0, 999);
    if(res.total >= mw && tgt.inv.hp.cur > 0){ tgt.inv.status.seriousWound = true; logShow(esc(tgt.name)+" 遭受重伤（单次伤害 " + res.total + " ≥ 体力上限一半 " + mw + "）"); }
    logAdd("dice", esc(tgt.name) + " HP " + hpBefore + " → " + tgt.inv.hp.cur + "（−" + res.total + "）");
    renderSanPanel(); renderChars();
    finish();
  }
  if(tgt.inv && !canEdit){
    flashChip("跑团中对方角色卡由 KP 落账：伤害已记入日志并同步");
    finish();
  } else if(tgt.inv){
    ui.ask(name+" 命中 "+tgt.name+"？造成 "+res.total+" 点 HP 伤害？", { title:"战斗伤害", icon:"🎲", ok:"扣 HP" }).then(function(yes){ if(yes) applyHp(); else finish(); });
  } else finish();
};

/* ---- SAN ---- */
app.rollSan = function(){
  if (!canAct()) { obBlock(); return; }
  var inv = state.investigators.filter(function(x){return x.id===$("sanInvestigator").value;})[0];
  if(!inv){ flashChip("先选调查员",true); return; }
  var succExpr = (($("sanSucc") ? $("sanSucc").value : "") || "").trim() || "1d3";
  var failExpr = (($("sanFail") ? $("sanFail").value : "") || "").trim() || "1d6";
  var cur = inv.san.cur;
  var r = rollPercentile("normal");
  var j = judge(clamp(cur,1,99), r.val);
  var pass = j.level!=="fail" && j.level!=="fumble";
  var loss = rollLoss(succExpr, failExpr);
  var critZero = !!(j.crit && houseRules().critZeroSan);
  var deduct = critZero ? 0 : (pass ? loss.succ : loss.fail);
  inv.san.cur = clamp(cur - deduct, 0, 99);
  var daily = trackDailySanLoss(inv, deduct, cur);
  var v=$("sanVerdict"); v.style.display="block";
  if(critZero){ v.className="verdict v-extreme"; v.textContent="SAN 大成功（村规免扣理智）"; }
  else if(pass){ v.className="verdict v-success"; v.textContent="SAN 检定成功"; }
  else if(j.level==="fumble"){ v.className="verdict v-fumble"; v.textContent="SAN 大失败"; }
  else { v.className="verdict v-fail"; v.textContent="SAN 检定失败"; }
  $("sanResult").textContent = r.val+" / "+cur+"  −"+deduct;
  $("sanBreak").textContent = "成功扣 " + loss.succ + "(" + loss.succDetail + ")，失败扣 " + loss.fail + "(" + loss.failDetail + ")；本次" + (critZero ? "大成功按村规免扣理智" : ((pass?"成功":"失败") + "扣 " + deduct)) + "，SAN " + cur + " → " + inv.san.cur + (j.level==="fumble"?"（大失败另议）":"");
  logAdd("san", invLabel(inv)+" SAN 检定 "+r.val+"/"+cur+" → "+(critZero?"大成功（村规免扣理智）":(pass?"成功":"失败"))+"，扣 "+deduct+"，SAN → "+inv.san.cur);
  if(inv.san.cur<=0){
    logShow(invLabel(inv)+" 理智归 0，陷入永久疯狂！");
  } else if(deduct>=5){
    logShow(invLabel(inv)+" 单次掉 SAN "+deduct+"（≥5），触发临时疯狂判定！可点「🌀 疯狂症状助手」掷智力检定与症状。");
  }
  if(daily.indef && inv.san.cur > 0){
    logShow(invLabel(inv)+" 单日累计掉 SAN "+daily.dayLoss+"（≥ 今日初始 1/5 即 "+daily.threshold+"），触发不定性疯狂！");
  }
  if(window.COC_AUDIO && !window.COC_AUDIO.muted && deduct >= 5) window.COC_AUDIO.playBuiltin("san");
  save(); renderSanPanel(); fillInvestigatorSelects(); fillSkillSelect(); renderPool(); publishNow();
};
app.manualSan = function(){
  var inv = state.investigators.filter(function(x){return x.id===$("sanInvestigator").value;})[0];
  if(!inv) return;
  if(!kpOnly("手动增减理智")) return;
  ui.input("SAN 变化：正为恢复，负为扣除（可写骰子表达式）",
    { title:"手动增减理智", icon:"🧠", ok:"结算", value:"-1d3", placeholder:"-1d6 或 +2",
      tip:"例：-1d3 掷三选一扣除，+2 直接恢复 2 点" }).then(function(n){
    if(n==null || !n.trim()) return;
    var sign = n.trim()[0]==="-"?-1:1; var expr = n.trim().replace(/^[+-]/,"")||"0";
    var res = rollExpr(expr); var delta = sign*res.total;
    var before = inv.san.cur;
    inv.san.cur = clamp(before+delta,0,99);
    logAdd("san", invLabel(inv)+" 手动 SAN "+n+" = "+delta+"，SAN → "+inv.san.cur);
    if(delta < 0){
      var dloss = -delta;
      var daily = trackDailySanLoss(inv, dloss, before);
      if(dloss >= 5) logShow(invLabel(inv)+" 单次掉 SAN "+dloss+"（≥5），触发临时疯狂判定！");
      if(daily.indef && inv.san.cur > 0) logShow(invLabel(inv)+" 单日累计掉 SAN "+daily.dayLoss+"（≥ "+daily.threshold+"），触发不定性疯狂！");
    }
    save(); renderSanPanel(); renderPool(); fillSkillSelect(); publishNow();
  });
};

/* ============================================================
   图片附件：桌面版自动落盘 userData/media（解除 5MB 限制），网页版回退 localStorage
   ============================================================ */
var IMG_MAX = 1600, IMG_Q = 0.85, IMG_BUDGET = window.COC_MEDIA ? window.COC_MEDIA.budgetBytes() : 4200000;
function imgKey(slug, id){ return LS_IMG + "#" + (slug || "") + "#" + id; }
function imgBucket(){ return CUR ? CUR.slug : "_default"; }
function imgGet(id){
  if(!id) return "";
  if(window.COC_MEDIA) return window.COC_MEDIA.get(PKG, imgBucket(), id, imgKey(imgBucket(), id));
  try{ return localStorage.getItem(imgKey(CUR ? CUR.slug : "", id)) || ""; }catch(e){ return ""; }
}
function imgPut(id, data){
  if(!id || !data) return false;
  if(window.COC_MEDIA){
    var ok = window.COC_MEDIA.put(PKG, imgBucket(), id, data, imgKey(imgBucket(), id));
    if(!ok) flashChip("本机图片存储已满：删掉几张或换小一点的图", true);
    return ok;
  }
  try{ localStorage.setItem(imgKey(CUR ? CUR.slug : "", id), data); return true; }
  catch(e){ flashChip("本机图片存储已满（浏览器约 5MB）：删掉几张或换小一点的图", true); return false; }
}
function imgDrop(id){
  if(!id) return;
  if(window.COC_MEDIA){ window.COC_MEDIA.drop(PKG, imgBucket(), id, imgKey(imgBucket(), id)); return; }
  try{ localStorage.removeItem(imgKey(CUR ? CUR.slug : "", id)); }catch(e){}
}
function imgDropList(list){ (list || []).forEach(function(m){ if(m && m.id) imgDrop(m.id); }); }
function imgPurgeCampaign(slug){
  var pre = LS_IMG + "#" + (slug || "") + "#";
  if(window.COC_MEDIA){ window.COC_MEDIA.purge(PKG, slug || "_default", pre); return; }
  var kill = [];
  try{ for(var i = 0; i < localStorage.length; i++){ var k = localStorage.key(i); if(k && k.indexOf(pre) === 0) kill.push(k); } }catch(e){}
  kill.forEach(function(k){ try{ localStorage.removeItem(k); }catch(e){} });
}
function imgUsedBytes(){
  if(window.COC_MEDIA) return window.COC_MEDIA.usedBytes(imgBucket(), imgKey(imgBucket(), ""));
  var pre = imgKey(CUR ? CUR.slug : "", ""), n = 0;
  try{
    for(var i = 0; i < localStorage.length; i++){
      var k = localStorage.key(i);
      if(k && k.indexOf(pre) === 0) n += (localStorage.getItem(k) || "").length + k.length;
    }
  }catch(e){}
  return n;
}
/* 读文件 → 等比缩到长边 maxSide（默认 IMG_MAX）→ JPEG；压完反而更大就用原图 */
function fileToImg(file, opts){
  opts = opts || {};
  var maxSide = opts.maxSide || IMG_MAX;
  var quality = opts.quality || IMG_Q;
  return new Promise(function(res, rej){
    var fr = new FileReader();
    fr.onerror = function(){ rej(new Error("read")); };
    fr.onload = function(){
      var raw = String(fr.result || "");
      var im = new Image();
      im.onerror = function(){ rej(new Error("decode")); };
      im.onload = function(){
        try{
          var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
          var long = Math.max(w, h) || 1;
          var sc = long > maxSide ? (maxSide / long) : 1;
          var nw = Math.max(1, Math.round(w * sc)), nh = Math.max(1, Math.round(h * sc));
          var cv = document.createElement("canvas"); cv.width = nw; cv.height = nh;
          var cx = cv.getContext("2d");
          cx.fillStyle = "#ffffff"; cx.fillRect(0, 0, nw, nh);
          cx.drawImage(im, 0, 0, nw, nh);
          var out = "";
          try{ out = cv.toDataURL("image/jpeg", quality); }catch(e2){ out = ""; }
          if(!out || out.length > raw.length) out = raw;
          res({ data: out, w: nw, h: nh, name: file.name || "image.jpg" });
        }catch(e){ rej(e); }
      };
      im.src = raw;
    };
    fr.readAsDataURL(file);
  });
}
function imgOwner(kind, id){
  var sc = state.scenario || {};
  if(kind === "clue") return findIn(sc.clues || [], id);
  if(kind === "loc") return findIn(sc.locations || [], id);
  if(kind === "npc") return findIn(sc.npcs || [], id);
  if(kind === "enc") return encHas(id);
  if(kind === "log") return state.log.filter(function(e){ return e.id === id; })[0];
  return null;
}
function renderKindOf(kind){
  if(kind === "clue") renderClues();
  else if(kind === "loc") renderLocations();
  else if(kind === "npc") renderNpcs();
  else { renderPool(); renderExplore(); }
}
function imgMetaById(id){
  var sc = state.scenario || {}, found = null;
  function scan(o){
    ((o && o.imgs) || []).forEach(function(m){ if(m && m.id === id) found = m; });
    if(o && o.map && o.map.imgId === id) found = { id: o.map.imgId, name: o.map.name || "地图底图", w: o.map.w, h: o.map.h };
  }
  (sc.clues || []).forEach(scan); (sc.locations || []).forEach(scan); (sc.npcs || []).forEach(scan);
  state.log.slice(0, 300).forEach(scan);
  encEach(scan);
  return found;
}
/* 缩略图区：canEdit 时给「+ 图片」和删除按钮；点开看大图 */
function imgBlock(kind, id, imgs, canEdit){
  imgs = imgs || [];
  if(!imgs.length && !canEdit) return "";
  var h = '<div class="imgrow"><span class="dim imgcap">图片</span>';
  h += imgs.map(function(m){
    return '<span class="imgcell" data-imgview="' + m.id + '" data-imgkind="' + kind + '" title="' + esc(m.name || "图片") + " · " + (m.w || "?") + "×" + (m.h || "?") + " · " + (m.kb || "?") + 'KB · 点击查看大图">' +
      '<img data-imgsrc="' + m.id + '" data-imgkind="' + kind + '" alt="">' +
      (canEdit ? '<button class="sm danger imgdel" data-imgdel="' + kind + ":" + id + ":" + m.id + '" title="删除这张图">×</button>' : "") +
      '</span>';
  }).join("");
  var tip = (kind === "enc") ? "私有笔记图片：只存本机、不回传 KP；可多选，自动等比压到长边 1600、不裁剪" : "可多选；自动等比压到长边 1600，不裁剪";
  if(canEdit) h += '<label class="imgadd" title="' + tip + '">+ 图片<input type="file" accept="image/*" multiple style="display:none" data-imgadd="' + kind + ":" + id + '"></label>';
  h += '</div>';
  return h;
}
/* 展示提示后附一句"含几张图"，提醒对方可以点开看 */
function imgNote(o){ var n = ((o && o.imgs) || []).length; return n ? ("（含 " + n + " 张图片，可点开查看）") : ""; }
/* NPC 进出场提示（发给玩家的口吻，不是 KP 操作日志） */
function npcSeenNote(n, on, locNames) {
  var where = (locNames || []).filter(Boolean).map(function (s) { return "「" + esc(s) + "」"; });
  var at = where.length ? (where.length === 1 ? "（在" + where[0] + "）" : "（在" + where.join("、") + "）") : "";
  return "「" + esc(n.name || "无名 NPC") + npcHtag(n) + "」" + (on ? "出现了" : "离开了") + at + (on ? imgNote(n) : "");
}
function locNamesOf(appearList) {
  var sc = state.scenario || {};
  return (appearList || []).map(function (a) { return (findIn(sc.locations || [], a.loc) || {}).name || ""; });
}
/* 展示/进出场等提示统一走 logShow：条目打 sys 标记，渲染成居中的系统提示、不带发言人 */
function logShow(text){ logAdd("note", text).sys = 1; }
/* 只写给你自己这一端：priv 让 redactView 把它滤掉，PL 的跑团记录和导出里都不会出现 */
function logKp(text){ var e = logAdd("note", text); e.sys = 1; e.priv = 1; }
/* 只有 KP/PL 打字的“跑团对话”和点“发出”的备团台词算发言；其余是系统提示（居中、不署名）。
   旧存档里没标 sys 的 note 一律当发言处理，免得历史记录的署名凭空消失。 */
function isSpeech(e){ return e.kind === "note" && !e.sys; }
function bindImgs(root){
  root = root || document;
  if(!root.querySelectorAll) return;
  root.querySelectorAll("[data-imgsrc]").forEach(function(im){
    if(im.__done) return;
    var id = im.getAttribute("data-imgsrc");
    var d = imgGet(id);
    if(d){
      im.src = d; im.style.display = ""; im.__done = 1;
      var ok = im.parentNode, ms = ok ? ok.querySelector(".imgmiss") : null;
      if(ms && ms.parentNode) ms.parentNode.removeChild(ms);
      return;
    }
    im.style.display = "none";
    var priv = im.getAttribute("data-imgkind") === "enc";
    var cell = im.parentNode;
    if(cell && !cell.querySelector(".imgmiss")){
      var sp = document.createElement("span");
      sp.className = "imgmiss"; sp.textContent = priv ? "本机缺图" : "⏳ 同步中";
      cell.appendChild(sp);
    }
    if(!priv) requestImgs([id]);
  });
  root.querySelectorAll("[data-imgview]").forEach(function(c){
    c.onclick = function(ev){
      var t = ev && ev.target;
      if(t && t.getAttribute && t.getAttribute("data-imgdel")) return;
      openImg(c.getAttribute("data-imgview"), c.getAttribute("data-imgkind"));
    };
  });
  root.querySelectorAll("[data-imgdel]").forEach(function(b){
    b.onclick = function(ev){
      if(ev){ ev.stopPropagation(); ev.preventDefault(); }
      var a = (b.getAttribute("data-imgdel") || "").split(":");
      app.delImg(a[0], a[1], a[2]);
    };
  });
  root.querySelectorAll("[data-imgadd]").forEach(function(inp){
    if(inp.__bound) return;
    inp.__bound = 1;
    inp.onchange = function(ev){ app.addImgs(inp.getAttribute("data-imgadd"), ev); };
  });
}
function openImg(id, kind){
  var box = $("imgModal"); if(!box) return;
  var data = imgGet(id);
  if(!data){
    if(kind === "enc"){ flashChip("这张私有图片不在本机（换过团本或清过存档）", true); return; }
    requestImgs([id]); flashChip("这张图还没同步过来，正在向对方索要…", true); return;
  }
  var im = $("imgModalImg"); if(im) im.src = data;
  var cap = $("imgModalCap");
  if(cap){ var m = imgMetaById(id); cap.textContent = m ? ((m.name || "图片") + " · " + (m.w || "?") + "×" + (m.h || "?") + " · " + (m.kb || "?") + "KB") : ""; }
  box.style.display = "flex";
}
app.closeImgModal = function(){
  var b = $("imgModal"); if(b) b.style.display = "none";
  var i = $("imgModalImg"); if(i) i.removeAttribute("src");
};
app.addImgs = function(spec, ev){
  var files = (ev && ev.target && ev.target.files) ? Array.prototype.slice.call(ev.target.files) : [];
  if(ev && ev.target) ev.target.value = "";
  if(!files.length) return;
  var a = String(spec || "").split(":"), kind = a[0], id = a[1];
  var owner = imgOwner(kind, id);
  if(!owner){ flashChip("找不到要挂图的条目", true); return; }
  owner.imgs = owner.imgs || [];
  var added = 0, chain = Promise.resolve();
  files.forEach(function(f){
    if(!f || !/^image\//i.test(f.type || "")) return;
    chain = chain.then(function(){ return fileToImg(f); }).then(function(r){
      if(imgUsedBytes() + r.data.length > IMG_BUDGET){ flashChip("图片存储快到上限（约 5MB），这张没存进来", true); return; }
      var iid = uid();
      if(!imgPut(iid, r.data)) return;
      owner.imgs.push({ id: iid, name: r.name, w: r.w, h: r.h, kb: Math.round(r.data.length / 1024) });
      added++;
    }).catch(function(){ flashChip("图片读取失败：" + (f.name || ""), true); });
  });
  chain.then(function(){
    if(kind === "enc"){
      encWriteBack(id, owner); renderExplore();
    } else {
      save(); renderKindOf(kind); publishNow();
      if(added) serveImgs(owner.imgs.slice(-added).map(function(m){ return m.id; }));
    }
    flashChip(added ? ("已加 " + added + " 张图片" + (kind === "enc" ? "（只存本机）" : "")) : "没有图片被添加");
  });
};
app.delImg = function(kind, id, imgId){
  ui.ask("删除这张图片？（只删这一张，条目本身不动）", { title:"删除图片", icon:"🖼", ok:"删除", danger:true }).then(function(yes){
    if(!yes) return;
    var owner = imgOwner(kind, id); if(!owner) return;
    owner.imgs = (owner.imgs || []).filter(function(m){ return m.id !== imgId; });
    imgDrop(imgId);
    if(kind === "enc"){ encWriteBack(id, owner); renderExplore(); }
    else { save(); renderKindOf(kind); publishNow(); }
  });
};
/* ---- 跑团对话里挂图 ---- */
app.nlAddImg = function(ev){
  var files = (ev && ev.target && ev.target.files) ? Array.prototype.slice.call(ev.target.files) : [];
  if(ev && ev.target) ev.target.value = "";
  if(!files.length) return;
  var added = 0, chain = Promise.resolve();
  files.forEach(function(f){
    if(!f || !/^image\//i.test(f.type || "")) return;
    chain = chain.then(function(){ return fileToImg(f); }).then(function(r){
      if(imgUsedBytes() + r.data.length > IMG_BUDGET){ flashChip("图片存储快到上限（约 5MB），这张没存进来", true); return; }
      var iid = uid();
      if(!imgPut(iid, r.data)) return;
      NLIMGS.push({ id: iid, name: r.name, w: r.w, h: r.h, kb: Math.round(r.data.length / 1024) });
      added++;
    }).catch(function(){ flashChip("图片读取失败：" + (f.name || ""), true); });
  });
  chain.then(function(){ renderNlComposer(); if(added) flashChip("已挂 " + added + " 张图片，发送后计入跑团记录"); });
};
app.nlDelImg = function(i){
  var m = NLIMGS[i]; NLIMGS.splice(i, 1);
  if(m) imgDrop(m.id);
  renderNlComposer();
};
/* ---- 联机取图：快照只带元数据，字节单独走一次 /event ---- */
function requestImgs(ids){
  if(!NET.online || !ids || !ids.length) return;
  var now = Date.now(); NET.imgAsked = NET.imgAsked || {};
  var want = ids.filter(function(id){ var t = NET.imgAsked[id]; return !t || (now - t) > 30000; }).slice(0, 6);
  if(!want.length) return;
  want.forEach(function(id){ NET.imgAsked[id] = now; });
  netPost("/event", { room: NET.room, from: NET.id, type: "imgreq", payload: { ids: want } }).catch(function(){});
}
function serveImgs(ids){
  if(!NET.online || !ids || !ids.length) return;
  ids.forEach(function(id){
    var data = imgGet(id); if(!data) return;
    netPost("/event", { room: NET.room, from: NET.id, type: "imgdata", payload: { id: id, data: data } }).catch(function(){});
  });
}
function imgScanTick(){
  if(!NET.online) return;
  var now = Date.now();
  if(now - (NET.lastImgScan || 0) < 6000) return;
  NET.lastImgScan = now;
  var ids = [], p = publicProject();
  function add(list){
    (list || []).forEach(function(o){
      ((o && o.imgs) || []).forEach(function(m){ if(m && m.id && !imgGet(m.id) && ids.indexOf(m.id) < 0) ids.push(m.id); });
      if(o && o.map && o.map.imgId && !imgGet(o.map.imgId) && ids.indexOf(o.map.imgId) < 0) ids.push(o.map.imgId);
      if(o && o.map && Array.isArray(o.map.overlays)){
        o.map.overlays.forEach(function(ov){
          if(ov && ov.revealed && ov.imgId && !imgGet(ov.imgId) && ids.indexOf(ov.imgId) < 0) ids.push(ov.imgId);
        });
      }
    });
  }
  add(p.clues); add(p.locations); add(p.npcs); add(state.log.slice(0, 150));
  if(ids.length) requestImgs(ids);
}
function imgSig(v){
  var n = 0;
  function add(list){
    (list || []).forEach(function(o){
      n += ((o && o.imgs) || []).length;
      if(o && o.map && o.map.imgId) n += 1;
    });
  }
  if(v){ add(v.clues); add(v.locations); add(v.npcs); add(v.log); }
  return n;
}
/* ---- 整团存档里带上图片字节 ---- */
function imgExportMap(){
  var out = {}, sc = state.scenario || {};
  function add(list){
    (list || []).forEach(function(o){
      ((o && o.imgs) || []).forEach(function(m){ if(m && m.id && !out[m.id]){ var d = imgGet(m.id); if(d) out[m.id] = d; } });
      if(o && o.map && o.map.imgId && !out[o.map.imgId]){ var md = imgGet(o.map.imgId); if(md) out[o.map.imgId] = md; }
    });
  }
  add(sc.clues); add(sc.locations); add(sc.npcs); add(state.log);
  return out;
}
function imgImportMap(map){
  if(!map) return;
  var n = 0;
  Object.keys(map).forEach(function(id){ if(typeof map[id] === "string" && map[id] && imgPut(id, map[id])) n++; });
  return n;
}
/* ---- log view ---- */
function renderLogView(){
  var host = $("fullLog"); if(!host) return;
  var proj = scnProj();
  host.innerHTML = state.log.length ? state.log.map(function(l){
    var who = isSpeech(l) ? '<span class="dim">['+esc(l.byName || "?")+(l.priv ? " · 只你可见" : "")+'] </span>' : (l.priv ? '<span class="dim">[仅KP] </span>' : '');
    return '<div class="li '+l.kind+'" id="li_'+l.id+'"><span class="t">'+l.t+'</span>'+vtTag(l)+'<span>'+who+l.text+'</span>'+(l.imgs && l.imgs.length ? imgBlock("log", l.id, l.imgs, false) : "")+(l.refs && l.refs.length ? refChips(l.id, l.refs, proj, null, "scn") : '')+'</div>';
  }).join("") : '<div class="empty">尚无日志</div>';
  $("logCount").textContent = "共 "+state.log.length+" 条";
  bindRefControls(host, renderLogView, null);
  bindImgs(host);
}
/* ---------- 跑团日志的本机搜索/筛选 ----------
   条件只活在内存里：不进存档、不进快照、不改任何一条记录，另一端完全看不到你筛了什么。
   命中先列在上面这摞里，点一行把下面完整列表滚到那条并描一圈金边。 */
var LF = { q:"", who:"", loc:"", kinds:{}, pick:"" };
var LF_KINDS = [ ["dice","🎲 骰点"], ["san","🧠 SanCheck"], ["burn","🔥 燃运"], ["op","🛠 操作"], ["talk","💬 发言"] ];
var LF_MAX = 300;
function lfKindIs(e, k){ return k === "talk" ? isSpeech(e) : e.kind === k; }
function lfTerms(){ return String(LF.q || "").trim().toLowerCase().split(/\s+/).filter(Boolean); }
function lfActive(){
  return !!(String(LF.q || "").trim() || LF.who || LF.loc || LF_KINDS.some(function(k){ return LF.kinds[k[0]]; }));
}
function lfRefLabel(r, proj){ var i = refInfo(r, proj); return i.kind + "：" + i.label; }
function lfHay(e, proj){
  return [ stripTags(e.text || ""), e.byName || "", e.priv ? "仅kp" : "", lfRefLabelAll(e, proj) ].join(" ").toLowerCase();
}
function lfRefLabelAll(e, proj){ return (e.refs || []).map(function(r){ return lfRefLabel(r, proj); }).join(" "); }
function lfFilter(){
  var proj = scnProj(), terms = lfTerms(), kinds = LF_KINDS.filter(function(k){ return LF.kinds[k[0]]; }).map(function(k){ return k[0]; });
  return state.log.filter(function(e){
    if (LF.who && (e.byName || "") !== LF.who) return false;
    if (LF.loc && !(e.refs || []).some(function(r){ return r.t === "l" && r.id === LF.loc; })) return false;
    if (kinds.length && !kinds.some(function(k){ return lfKindIs(e, k); })) return false;
    if (terms.length){ var hay = lfHay(e, proj); if (!terms.every(function(t){ return hay.indexOf(t) >= 0; })) return false; }
    return true;
  });
}
/* 命中片段包 <mark>：先按原文取区间再分段转义，避免把 &amp; 或标签本身切开 */
function lfMark(s){
  var terms = lfTerms();
  if (!terms.length) return esc(s);
  var low = String(s).toLowerCase(), spots = [];
  terms.forEach(function(t){
    var i = low.indexOf(t);
    while (i >= 0) { spots.push([i, i + t.length]); i = low.indexOf(t, i + t.length); }
  });
  spots.sort(function(a,b){ return a[0] - b[0] || b[1] - a[1]; });
  var out = "", cur = 0;
  spots.forEach(function(sp){
    if (sp[0] < cur) return;
    out += esc(String(s).slice(cur, sp[0])) + "<mark>" + esc(String(s).slice(sp[0], sp[1])) + "</mark>";
    cur = sp[1];
  });
  return out + esc(String(s).slice(cur));
}
function lfLocLabel(){
  var i = refInfo({ t:"l", id: LF.loc }, scnProj());
  return i.kind + "：" + i.label;
}
function lfPickHtml(kind){
  var proj = scnProj(), rows = [];
  if (kind === "who"){
    var m = {};
    state.log.forEach(function(e){ var w = e.byName || "（无署名）"; m[w] = (m[w] || 0) + 1; });
    rows = Object.keys(m).map(function(w){ return { v:w, n:m[w], lab:w }; });
  } else {
    var mm = {};
    state.log.forEach(function(e){
      (e.refs || []).forEach(function(r){
        if (r.t !== "l") return;
        var cur = mm[r.id] || (mm[r.id] = { n:0, lab: lfRefLabel(r, proj) });
        cur.n++;
      });
    });
    rows = Object.keys(mm).map(function(id){ return { v:id, n:mm[id].n, lab:mm[id].lab }; });
  }
  rows.sort(function(a,b){ return b.n - a.n || String(a.lab).localeCompare(String(b.lab)); });
  if (!rows.length) return '<span class="dim">' + (kind === "who" ? "这份记录里还没有署名。" : "还没有记录挂上地点：在跑团对话里挂「索引跳转」就能按地点筛。") + '</span>';
  var fn = kind === "who" ? "data-lfwho" : "data-lfloc";
  return '<span class="dim">只看</span>' + rows.map(function(r){
    /* 名字与地点 id 走 data-* 再绑事件：调查员名字里有单引号也不会把内联 onclick 打断 */
    return '<span class="chip' + (String(kind === "who" ? LF.who : LF.loc) === String(r.v) ? " on" : "") + '" ' + fn + '="' + esc(r.v) + '" title="' + esc(r.lab) + '">' + esc(r.lab) + " " + r.n + "</span>";
  }).join("") + '<button class="sm ghost" data-lfopen="">收起</button>';
}
function bindLfChips(host){
  if (!host) return;
  host.querySelectorAll("[data-lfopen]").forEach(function(el){ el.onclick = function(){ app.lfPick(el.getAttribute("data-lfopen")); }; });
  host.querySelectorAll("[data-lfwho]").forEach(function(el){ el.onclick = function(){ app.lfWho(el.getAttribute("data-lfwho")); }; });
  host.querySelectorAll("[data-lfloc]").forEach(function(el){ el.onclick = function(){ app.lfLoc(el.getAttribute("data-lfloc")); }; });
  host.querySelectorAll("[data-lfclear]").forEach(function(el){ el.onclick = function(){ var k = el.getAttribute("data-lfclear"); if (k === "who") app.lfWhoOff(); else if (k === "loc") app.lfLocOff(); else app.lfClearQ(); }; });
}
function renderLf(){
  var bar = $("lfChips"), info = $("lfInfo"), res = $("lfRes"), pick = $("lfPick");
  if (!bar || !info || !res || !pick) return;
  var h = "";
  LF_KINDS.forEach(function(k){
    var n = state.log.filter(function(e){ return lfKindIs(e, k[0]); }).length;
    if (!n && !LF.kinds[k[0]]) return;
    h += '<span class="chip' + (LF.kinds[k[0]] ? " on" : "") + '" title="只看' + k[1] + '的记录' + n + '条（本机筛选，不改记录）" onclick="app.lfKind(\'' + k[0] + '\')">' + k[1] + " " + n + "</span>";
  });
  h += '<span class="chip' + (LF.who ? " on" : "") + '" data-lfopen="who" title="' + (LF.who ? "换一个人：再列出这份记录里都有谁" : "只看某个人署名的记录") + '">👤 ' + esc(LF.who || "只看某人") + "</span>";
  if (LF.who) h += '<span class="chip x" data-lfclear="who" title="取消只看某人">✕</span>';
  h += '<span class="chip' + (LF.loc ? " on" : "") + '" data-lfopen="loc" title="' + (LF.loc ? "换一个地点：再列出记录里挂过的地点" : "只看挂上某个地点的记录") + '">📍 ' + esc(LF.loc ? lfLocLabel() : "只看这个地点") + "</span>";
  if (LF.loc) h += '<span class="chip x" data-lfclear="loc" title="取消只看这个地点">✕</span>';
  if (String(LF.q || "").trim()) h += '<span class="chip on" data-lfclear="q" title="清空关键词">🔎 ' + esc(LF.q) + ' ✕</span>';
  var on = lfActive();
  bar.innerHTML = h + (on ? '<button class="sm ghost" onclick="app.lfClearAll()">清除筛选</button>' : "");
  bindLfChips(bar);
  pick.innerHTML = LF.pick ? lfPickHtml(LF.pick) : "";
  bindLfChips(pick);
  if (!on){ res.style.display = "none"; res.innerHTML = ""; info.innerHTML = ""; return; }
  var hits = lfFilter(), shown = hits.slice(0, LF_MAX);
  info.innerHTML = '筛出 <b>' + hits.length + "</b> / 共 " + state.log.length + " 条（只挑给你看，一条都不改；点一行跳到下面那条记录）" +
    (hits.length > shown.length ? "，上面先列前 " + LF_MAX + " 条" : "");
  res.style.display = "";
  res.innerHTML = shown.length ? shown.map(function(e){
    var tag = TALK_TAGS[e.kind] ? '<span class="tagx">' + TALK_TAGS[e.kind] + "</span>" : (isSpeech(e) ? "" : '<span class="tagx">·系统·</span>');
    var who = e.byName ? '<span class="who">' + esc(e.byName) + (e.priv ? " ·只你可见" : "") + "</span>" : "";
    var refs = (e.refs || []).map(function(r){
      var lab = lfRefLabel(r, scnProj());
      return '<span class="chip ref" data-jump="scn|' + r.t + "|" + r.id + '" title="' + esc(lab) + '">' + esc(lab) + "</span>";
    }).join("");
    return '<div class="li ' + (e.kind || "note") + '" onclick="app.lfJump(\'' + e.id + '\')" title="点一下跳到下面完整记录里的这一条">' +
      '<span class="t">' + e.t + "</span>" + vtTag(e) + tag + who + "<span>" + lfMark(stripTags(e.text || "")) + "</span>" + refs + "</div>";
  }).join("") : '<div class="empty">没有符合条件的记录</div>';
  bindRefControls(res, renderLf, null);
}
function lfReset(){
  LF = { q:"", who:"", loc:"", kinds:{}, pick:"" };
  var el = $("lfQ"); if (el) el.value = "";
}
app.lfQ = function(v){ LF.q = v || ""; renderLf(); };
app.lfKind = function(k){ LF.kinds[k] = !LF.kinds[k]; LF.pick = ""; renderLf(); };
app.lfPick = function(kind){ LF.pick = (kind && LF.pick === kind) ? "" : (kind || ""); renderLf(); };
app.lfWho = function(w){ LF.who = LF.who === w ? "" : w; LF.pick = ""; renderLf(); };
app.lfLoc = function(id){ LF.loc = LF.loc === id ? "" : id; LF.pick = ""; renderLf(); };
app.lfWhoOff = function(){ LF.who = ""; renderLf(); };
app.lfLocOff = function(){ LF.loc = ""; renderLf(); };
app.lfClearQ = function(){ LF.q = ""; var el = $("lfQ"); if (el) el.value = ""; renderLf(); };
app.lfClearAll = function(){ lfReset(); renderLf(); };
app.lfJump = function(id){
  var el = $("li_" + id);
  if (!el) { flashChip("这一条已经不在下面的列表里了", true); return; }
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.style.boxShadow = "0 0 0 2px var(--gold2)";
  setTimeout(function(){ el.style.boxShadow = ""; }, 1600);
};
function renderPool(){
  var host = $("recentPool");
  talkThread();
  if(!host) return;
  var dice = state.log.filter(function(l){return l.kind==="dice"||l.kind==="san";}).slice(0,10);
  host.innerHTML = dice.length ? dice.map(function(l){ return '<div class="li '+l.kind+'"><span class="t">'+l.t+'</span>'+vtTag(l)+'<span>'+l.text+'</span></div>'; }).join("") : '<div class="empty">本轮还没有骰点</div>';
}

/* ============================================================
   INVESTIGATORS CRUD
   ============================================================ */
/* 一个 PL 在一个团本里只能有一张卡：建卡入口只在“本团还没有卡”时出现 */
function canCreateInv(){
  var mine = myInv();
  if (mine) {
    ui.tell("本团已经有一张调查员：" + invPlain(mine) + "。\n一个玩家在一个团本里只跑一张卡，要先删掉它才能再建或再导入。");
    return false;
  }
  return true;
}
app.newInvestigator = function(){
  if (!canCreateInv()) return;
  ui.input("新调查员的姓名（属性先按模板给，建好再改）",
    { title:"新建调查员", icon:"🔦", ok:"建卡", value:"调查员", placeholder:"例如 艾伦·韦克菲尔德" }).then(function(name){
    if(name==null) return;
    var inv = newInvestigatorTemplate(name.trim() || "调查员");
    inv.owner = NET.id;
    state.investigators.push(inv); state.myInvId = inv.id; ensureCur(inv);
    if(!state.active) state.active = inv.id;
    save(); renderChars(); fillInvestigatorSelects(); renderSanPanel();
    flashChip("已创建 "+inv.name);
  });
};
/* 一键载入一张资料齐全的示例调查员，方便测试各功能 */
app.addSampleInvestigator = function(){
  if (!canCreateInv()) return;
  var inv = newInvestigatorTemplate("沈明远");
  inv.concept = "温和而执着的学者"; inv.occupation = "大学历史讲师"; inv.age = 36;
  inv.attributes = {str:55,con:50,siz:65,dex:60,app:65,int:80,pow:70,edu:85,luck:55};
  inv.skills = {"侦查 (Spot Hidden)":60,"聆听 (Listen)":50,"图书馆使用 (Library Use)":75,"历史":80,"心理学 (Psychology)":55,"语言(母语)":90,"外语 (Other Language)":50,"神秘学 (Occult)":45,"克苏鲁神话 (Cthulhu Mythos)":15,"说服 (Persuade)":60,"急救 (First Aid)":40,"闪避 (Dodge)":30,"恐吓 (Intimidate)":35,"潜行 (Silent Move)":30,"估价 (Appraise)":40};
  inv.mov = 8;
  inv.items = "老式笔记本、放大镜、铜制书签";
  inv.phobias = "幽闭恐惧（黑暗密闭空间）";
  inv.owner = NET.id;
  state.investigators.push(inv); state.myInvId = inv.id; ensureCur(inv);
  inv.san.cur = 70; inv.hp.cur = 8; inv.mp.cur = 10; inv.luck.cur = 55;
  state.active = inv.id; save();
  renderAll(); switchTab("chars");
  flashChip("已载入示例调查员 " + inv.name);
  logShow("载入示例调查员 " + inv.name + "（" + inv.occupation + "）");
};

var CUR_NAME = {san:"SAN 理智", hp:"HP 体力", mp:"MP 魔法", luck:"幸运", mov:"MOV 移动力"};
var STATUS_NAME = {tempInsane:"临时疯狂", indInsane:"长期疯狂", seriousWound:"重伤"};
/* 调查员永远公开（不受「未公开」那套过滤），但死亡要在所有记录里跟着名字显示。
   死亡只写在展示与落日志的那一刻，inv.name 本身不带后缀——改名、导卡、快照、下拉回填都不会把「（已死亡）」焊进名字里。 */
function invDead(inv){ return !!(inv && inv.status && inv.status.dead); }
function invPlain(inv){ return inv ? inv.name + (invDead(inv) ? "（已死亡）" : "") : ""; }
function invLabel(inv){ return inv ? esc(inv.name) + (invDead(inv) ? "（已死亡）" : "") : ""; }
app.setCur = function(field, val){
  var inv = activeInv(); if(!inv) return;
  if(field==="san"){ if(!kpOnly("手动增减理智")) { renderSanPanel(); return; } }
  else if(!curEditable(inv)){ flashChip(curLockTip(), true); renderSanPanel(); return; }
  var hi = (field==="hp"||field==="mp") ? 999 : 99;
  var before = field==="mov" ? inv.mov : inv[field].cur;
  var next = clamp(+val||0, field==="mov" ? 1 : 0, hi);
  if(field==="mov") inv.mov = next; else inv[field].cur = next;
  if(next !== before) logAdd("op", invLabel(inv)+" "+CUR_NAME[field]+" "+before+" → "+next+"（"+(MODE==="kp"?"KP 手动设置":"玩家自己调整")+"）");
  save(); renderSanPanel(); renderPool(); fillSkillSelect(); publishNow();
};
app.setStatus = function(key,val){
  var inv = activeInv(); if(!inv) return;
  if(key === "dead"){ if(!kpOnly("标记调查员死亡")) { renderSanPanel(); return; } }
  else if(!curEditable(inv)){ flashChip(curLockTip(), true); renderSanPanel(); return; }
  inv.status[key]=val;
  if(key === "dead")
    logAdd("op", esc(inv.name) + (val ? " 死亡（之后的记录里名字都带「（已死亡）」）" : " 复活（名字后面的「（已死亡）」取消）"));
  else logAdd("op", invLabel(inv)+" "+(STATUS_NAME[key]||key)+" "+(val?"标记为「是」":"取消标记"));
  save(); renderSanPanel(); renderChars(); renderPool(); fillInvestigatorSelects(); renderDmgTargets(true); publishNow();
};
app.setMeta = function(field, val){
  var inv = activeInv(); if(!inv) return;
  if(field==="statusNotes" && !curEditable(inv)){ flashChip(curLockTip(), true); renderSanPanel(); return; }
  if(field==="items") inv.items=val; else if(field==="phobias") inv.phobias=val; else if(field==="statusNotes") inv.status.notes=val;
  else inv[field]=val;
  save();
};
app.selectActive = function(id){ state.active=id; save(); renderChars(); fillInvestigatorSelects(); renderSanPanel(); updateActiveChip(); flashChip("当前："+nameOf(id)); };
/* 提交本团上阵：把自己这一张交给 KP；再点一次撤回，KP 端随之移除 */
app.submitOnstage = function (id) {
  var inv = findInv(id); if (!inv) return;
  if (isKpSide()) { flashChip("调查员由 PL 自己提交上阵，KP 端不需要这个按钮", true); return; }
  var others = onstageInvs().filter(function (x) { return x.id !== inv.id; });
  if (inv.onstage) {
    /* 开团期间本团名单是锁住的：中途撤人会让 KP 那边正在跑的卡凭空消失 */
    if (state.running) { flashChip("KP 已开团：本团上阵的调查员要等 KP 收团后才能撤回", true); return; }
    ui.ask("撤回「" + invPlain(inv) + "」的本团上阵？", { title:"撤回上阵", icon:"↩", ok:"撤回", danger:true,
      cancel:"继续跑", tip: NET.online ? "撤回后这张卡立即从 KP 的本团调查员里消失，KP 期间在卡上做的改动不会带回你这边。"
                                        : "当前未联机：下次加入房间时才会从 KP 端移除。" }).then(function(yes){
      if(!yes) return;
      inv.onstage = 0;
      save(); renderChars(); renderSanPanel(); renderNetPublic();
      publishNow();
      flashChip("已撤回 " + invPlain(inv) + "：" + (NET.online ? "KP 端本团已看不到这张卡" : "未联机，下次联机时生效"));
    });
    return;
  }
  ui.ask("把「" + invPlain(inv) + "」提交为本次跑团真正使用的调查员？", { title:"提交本团上阵", icon:"📤", ok:"提交上阵",
    tip: (others.length ? "本团你已经提交过 " + others.map(function (o) { return "「" + invPlain(o) + "」"; }).join("、") + "——点确定会把它们撤下来。"
                        : "只有这张卡会上行给 KP，之后的属性 / HP / SAN 由他落账；一个团本只跑一张，要换人先删掉它。") }).then(function(yes){
    if(!yes) return;
    others.forEach(function (o) { o.onstage = 0; });
    inv.onstage = 1;
    state.active = inv.id;
    save(); renderChars(); fillInvestigatorSelects(); renderSanPanel(); updateActiveChip(); renderNetPublic();
    publishNow();
    flashChip("已提交 " + invPlain(inv) + " 上阵" + (NET.online ? "：已发给 KP" : "（未联机：加入房间后自动发给 KP）"));
  });
};
function nameOf(id){ var x=state.investigators.filter(function(a){return a.id===id;})[0]; return x?invPlain(x):"—"; }
/* 删自己这张卡：本机的卡连同技能一起消失，同时通知 KP 把它从本团花名册里去掉，删完才能再建 */
app.delInvestigator = function(id){ var x=state.investigators.filter(function(a){return a.id===id;})[0]; if(!x)return;
  if (!isLocalInv(x)) { flashChip("队友的卡只读：要删请让他在自己端删", true); return; }
  if (state.running && x.onstage) { flashChip("KP 已开团：这张卡正在本团上阵，删卡等同于撤人，等 KP 收团后再删", true); return; }
  ui.ask("删除调查员 " + invPlain(x) + "？", { title:"删除调查员", icon:"🗑", ok:"删除", danger:true,
    tip:"这张卡连同技能、随身物品一起从本机消失，不可恢复；KP 那边的本团花名册也会同步移除它，删掉之后才能建下一张。" }).then(function(yes){
    if(!yes) return;
    state.investigators=state.investigators.filter(function(a){return a.id!==id;});
    if(state.myInvId===id) state.myInvId="";
    if(state.active===id) state.active=state.investigators[0]?state.investigators[0].id:null;
    save(); renderChars(); fillInvestigatorSelects(); renderSanPanel(); updateActiveChip(); renderNetPublic();
    publishNow();
    flashChip("已删除 " + invPlain(x) + (NET.online ? "：已通知 KP" : "：下次联机时从 KP 端移除"));
  }); };
/* KP 端：把某张卡移出本团。只动你这份团本，玩家本机那张卡还在，他那边的上阵会同步撤下来 */
app.dropFromRoster = function(id){
  var x = findInv(id); if (!x) return;
  ui.ask("把「" + invPlain(x) + "」移出本团？", { title:"移出本团", icon:"↩", ok:"移出", danger:true,
    tip:"只删掉你这份团本里的这张卡，玩家本机那张卡与数值都不受影响；他那边的「本团上阵」会跟着撤回，想归队再点一次「📤 提交本团上阵」就带着原来的数值回到你这里。" }).then(function(yes){
    if (!yes) return;
    state.investigators = state.investigators.filter(function (i) { return i.id !== id; });
    if (state.active === id) state.active = null;
    save(); syncRosterActive(); renderAll();
    if (NET.online && NET.role === "kp") {
      NET.lastKpSig = kpSig(); publishSnapshot();
      /* 不通知本人，他会以为自己还在场上：下一次改动又把卡推回来，看起来像“移出没生效” */
      if (x.owner) netPost("/event", { room: NET.room, from: NET.id, type: "kick", payload: { invId: id, owner: x.owner } }).catch(function () {});
    }
    flashChip("已把 " + invPlain(x) + " 移出本团");
  });
};
function updateActiveChip(){ $("activeChip").textContent = state.active? ("当前："+nameOf(state.active)) : "未选调查员"; }

var charFilter = false;
app.viewChar = function(id){ state.active=id; charFilter=false; save(); renderChars(); fillInvestigatorSelects(); renderSanPanel(); updateActiveChip(); flashChip("查看："+nameOf(id)); };
app.toggleAllChars = function(){ charFilter=!charFilter; renderChars(); };
function renderCharNav(){
  var nav=$("charNav"); if(!nav) return;
  var html='<span class="chip'+(charFilter?" on":"")+'" data-all="1">▦ 全部</span>';
  roster().forEach(function(inv){
    var on = (!charFilter && inv.id===state.active) ? " on" : "";
    html += '<span class="chip'+on+'" data-id="'+inv.id+'">'+(inv.onstage?"★ ":"")+invLabel(inv)+'</span>';
  });
  nav.innerHTML = html || '<span class="dim">暂无调查员</span>';
  nav.querySelectorAll("[data-id]").forEach(function(el){ el.onclick=function(){ app.viewChar(el.getAttribute("data-id")); }; });
  var ab=nav.querySelector("[data-all]"); if(ab) ab.onclick=function(){ app.toggleAllChars(); };
}
function renderChars(){
  var host = $("charList");
  adoptMyInv(); syncRosterActive();
  var create = $("invCreateBtns");
  if (create) create.style.display = (MODE === "pl" && !myInv()) ? "inline-flex" : "none";
  var tipPl = $("invTipPl");
  if (tipPl) tipPl.textContent = myInv()
    ? "本团那张卡是「" + invPlain(myInv()) + "」：一个团本只跑一张，要换人先点卡上的「删除」。"
    : "一个团本只跑一张卡：先建卡或导入，再点卡上的「📤 提交本团上阵」把它交给 KP。";
  renderCharNav();
  renderRunBar();
  var list = roster();
  if(!list.length){
    host.innerHTML = (MODE === "kp")
      ? '<div class="empty">本团还没有调查员。玩家在他那端点「📤 提交本团上阵」后，卡会自动出现在这里；离线备团时这里本来就是空的，开团后保留开团时在册的卡。</div>'
      : '<div class="empty">还没有调查员，点上方"+ 新建调查员"，或用"导入 Excel 角色卡"读入你的 .xlsx。</div>';
    return;
  }
  var showList = charFilter ? list : (function(){ var t=list.filter(function(x){return x.id===state.active;})[0]||list[0]; return t?[t]:[]; })();
  var kpMode = (MODE === "kp");
  var running = !!state.running;
  host.innerHTML = showList.map(function(inv){
    var dv = derived(inv); var isActive = inv.id===state.active;
    var isMine = isLocalInv(inv);
    var canEditFull = kpMode || (!running && isMine);
    var canEditItems = kpMode || isMine;
    var roAttr = canEditFull ? '' : ' readonly="readonly"';
    var roItm  = canEditItems ? '' : ' readonly="readonly"';
    var disBtn = canEditFull ? '' : ' disabled';
    var lock_hint = '';
    if (!kpMode && running && isMine) lock_hint = '<span class="tag" style="color:var(--danger)">🎬 跑团中 · 仅可改随身物品（理智/幸运随 SanCheck、燃运变动）</span>';
    else if (!kpMode && !isMine) lock_hint = '<span class="tag">只读 · 卡主不是自己</span>';
    /* 「本团上阵」只由 PL 自己点；KP 端看到的卡本来就是 PL 提交过来的，不需要这个标记 */
    var onstage_tag = (!kpMode && inv.onstage) ? '<span class="tag onstage">📤 本团上阵 · 已提交给 KP</span>' : '';
    var submit_btn = '';
    if (!kpMode && isOwnInv(inv)) {
      submit_btn = '<div><label>&nbsp;</label><button class="sm' + (inv.onstage ? ' danger' : ' onstage') +
        '" title="' + (inv.onstage ? (state.running ? 'KP 已开团：本团上阵要等 KP 收团后才能撤回' : '撤回：这张卡将立即从 KP 的本团调查员里移除') : '提交：把本次跑团真正使用的调查员交给 KP，其余卡留在本机') +
        '" onclick="app.submitOnstage(\'' + inv.id + '\')">' +
        (inv.onstage ? '↩ 撤回上阵' : '📤 提交本团上阵') + '</button></div>';
    }
    var attrs = CORE_ATTRS.map(function(a){
      return '<div><label>'+a[1]+' <span class="dim">'+a[0].toUpperCase()+'</span></label><input type="number" value="'+inv.attributes[a[0]]+'"'+roAttr+
        ' onchange="app.charAttr(\''+inv.id+'\',\''+a[0]+'\',this.value)"></div>';
    }).join("");
    var growthMap = inv.growth || {};
    var canGrow = kpMode || isMine;
    var skills = Object.keys(inv.skills).map(function(s){
      var grown = !!growthMap[s];
      return '<div class="skillrow">'+
        '<input type="checkbox" class="grow-cb" '+(grown?'checked':'')+(canGrow?'':' disabled')+' title="技能成长勾（检定成功会自动打勾，幕间成长统一结算）" onchange="app.toggleSkillGrowth(\''+inv.id+'\',\''+esc(s)+'\',this.checked)">'+
        '<input value="'+esc(s)+'"'+roAttr+' onchange="app.renameSkill(\''+inv.id+'\',\''+esc(s)+'\',this.value)">'+
        '<input type="number" value="'+inv.skills[s]+'"'+roAttr+' onchange="app.charSkill(\''+inv.id+'\',\''+esc(s)+'\',this.value)">'+
        (kpMode ? '' : '<button class="sm ghost" title="带到检定页掷这把技能" onclick="app.checkSkillInline(\''+inv.id+'\',\''+esc(s)+'\')">检定 ▸</button>')+
        '<button class="sm danger"'+disBtn+' title="删除这条技能" onclick="app.charDelSkill(\''+inv.id+'\',\''+esc(s)+'\')">×</button></div>';
    }).join("");
    var weapons = (Array.isArray(inv.weapons) ? inv.weapons : []).map(function(w){
      return '<div class="weapon-row">'+
        '<input value="'+esc(w.name||"")+'"'+roItm+' placeholder="武器名（如 左轮手枪）" onchange="app.updWeapon(\''+inv.id+'\',\''+w.id+'\',\'name\',this.value)">'+
        '<input value="'+esc(w.expr||"1d6")+'"'+roItm+' placeholder="伤害（如 1d10）" onchange="app.updWeapon(\''+inv.id+'\',\''+w.id+'\',\'expr\',this.value)">'+
        '<select'+(canEditItems?'':' disabled')+' onchange="app.updWeapon(\''+inv.id+'\',\''+w.id+'\',\'dbMode\',this.value)">'+
          '<option value="none"'+(w.dbMode==="none"?' selected':'')+'>远程/无DB</option>'+
          '<option value="full"'+(w.dbMode==="full"?' selected':'')+'>近战/+全DB</option>'+
          '<option value="half"'+(w.dbMode==="half"?' selected':'')+'>投掷/+半DB</option>'+
        '</select>'+
        '<button class="sm ghost ob-hide" onclick="switchTab(\'dice\');flashChip(\'已在伤害快捷区显示你的武器\')">去掷 ▸</button>'+
        '<button class="sm danger"'+(canEditItems?'':' disabled')+' onclick="app.delWeapon(\''+inv.id+'\',\''+w.id+'\')">×</button>'+
      '</div>';
    }).join("");
    /* 卡上的操作分两端：KP 只维护在册的卡（没有建/删/导），PL 只动自己那张，队友的卡只读 */
    var cardBtns = '<div><label>&nbsp;</label><button class="sm ghost"'+disBtn+' onclick="app.charAddSkill(\''+inv.id+'\')">+ 技能</button></div>'+
      '<div><label>&nbsp;</label><button class="sm"'+disBtn+' onclick="app.selectActive(\''+inv.id+'\')">设为当前</button></div>'+
      submit_btn;
    if (kpMode) {
      cardBtns += '<div><label>&nbsp;</label><button class="sm ghost" title="把这张调查员卡改绑给另一位在线玩家或新设备（如玩家从电脑换到手机）" onclick="app.rebindOwner(\''+inv.id+'\')">🔄 改绑卡主</button></div>'+
        '<div><label>&nbsp;</label><button class="sm danger ghost" title="只从你这份团本里移除，玩家本机那张卡还在；他那端的「本团上阵」会同步撤回" onclick="app.dropFromRoster(\''+inv.id+'\')">移出本团</button></div>';
    } else if (isMine) {
      cardBtns += '<div><label>&nbsp;</label><button class="sm ghost" onclick="app.exportCard(\''+inv.id+'\')">导出卡</button></div>'+
        '<div><label>&nbsp;</label><button class="sm danger"'+disBtn+' onclick="app.delInvestigator(\''+inv.id+'\')">删除</button></div>';
    }
    var owner_tag = (kpMode && inv.owner) ? '<span class="tag" title="当前卡主连接 ID：'+esc(inv.owner)+'">卡主：'+esc(ownerDisplayName(inv.owner))+'</span>' : '';
    var nameW = Math.max(120, Math.min(360, String(inv.name || "").length * 17 + 34));
    return '<div class="card" '+(isActive?'style="border-color:var(--gold)"':'')+'>'+
      '<h2><input class="row-name" style="width:'+nameW+'px" value="'+esc(inv.name)+'"'+roAttr+' placeholder="调查员名（点这里改名）" data-nametip="调查员名"'+(canEditFull?'':' data-nametip-hint=" · 由卡主（或开团后的 KP）维护"')+' oninput="app.invNameWidth(this)" onchange="app.renameInv(\''+inv.id+'\',this.value)">'+
        (isActive?' <span class="badge cool">当前</span>':'')+
        (invDead(inv)?' <span class="badge hot" title="死亡由 KP 在状态区标记；记录里的名字都会带上「（已死亡）」，卡上的名字本身不改">💀 已死亡</span>':'')+onstage_tag+owner_tag+lock_hint+
        '<span class="tag">HP '+inv.hp.cur+'/'+dv.hpMax+' · SAN '+inv.san.cur+' · MP '+inv.mp.cur+'/'+dv.mpMax+' · 幸运 '+inv.luck.cur+'/'+dv.luckMax+' · DB '+dv.db+'</span></h2>'+
      '<div class="row" style="margin-bottom:12px">'+
        '<div><label>概念 Concept</label><input value="'+esc(inv.concept)+'"'+roAttr+' onchange="app.charField(\''+inv.id+'\',\'concept\',this.value)"></div>'+
        '<div><label>职业 Occupation</label><input value="'+esc(inv.occupation)+'"'+roAttr+' onchange="app.charField(\''+inv.id+'\',\'occupation\',this.value)"></div>'+
        '<div style="max-width:90px"><label>年龄</label><input type="number" value="'+inv.age+'"'+roAttr+' onchange="app.charAttrNum(\''+inv.id+'\',\'age\',this.value)"></div>'+
      '</div>'+
      '<div class="attrgrid">'+attrs+'</div>'+
      '<div class="statline" style="margin-bottom:12px"><span>衍生 → HP '+dv.hpMax+'（重伤≥'+dv.majorWound+'） · MP '+dv.mpMax+' · 灵感 '+dv.idea+' · 知识 '+dv.know+' · 体格 '+dv.build+' · DB '+dv.db+' · 建议MOV '+dv.movSuggest+'</span></div>'+
      '<div class="row" style="margin-bottom:12px">'+
        '<div style="flex:2"><label>技能表 <span class="dim">（左侧勾选 = 成长勾 ✓，共 '+Object.keys(growthMap).filter(function(k){return growthMap[k];}).length+' 项待成长）</span></label></div>'+
        cardBtns+
      '</div>'+
      '<div style="margin-bottom:12px">'+skills+'</div>'+
      '<div class="row" style="margin-bottom:6px;align-items:center"><div style="flex:2"><label>自定义武器栏 <span class="dim">（自动出现在「掷骰·检定」页的战斗伤害快捷区，区分近战 DB / 远程无 DB）</span></label></div><div><button class="sm ghost"'+(canEditItems?'':' disabled')+' onclick="app.addWeapon(\''+inv.id+'\')">+ 添加武器</button></div></div>'+
      '<div style="margin-bottom:12px">'+(weapons || '<div class="dim">暂无自定义武器（可使用战斗快捷区默认武器，或点「+ 添加武器」）</div>')+'</div>'+
      '<div class="row"><div><label>随身物品 Items'+(running&&!kpMode?' <span class="dim">(跑团中，此处可改)</span>':'')+'</label><textarea'+roItm+' onchange="app.charField(\''+inv.id+'\',\'items\',this.value)">'+esc(inv.items)+'</textarea></div>'+
      '<div><label>恐惧症 / 疯狂后遗症</label><textarea'+roAttr+' onchange="app.charField(\''+inv.id+'\',\'phobias\',this.value)">'+esc(inv.phobias)+'</textarea></div></div>'+
    '</div>';
  }).join("");
}
function renderRunBar(){
  var bar = $("runBar"); if (!bar) return;
  var kpMode = (MODE === "kp");
  var run = !!state.running;
  var s = '<span class="chip' + (run ? ' on' : '') + '"' + (kpMode ? ' style="cursor:pointer" title="点击切换备团 / 跑团模式"' : '') + ' id="btnToggleRun">' +
    (kpMode ? (run ? "🎬 跑团中（点此收团）" : "🛠 备团中（点此开团）") : (run ? "🎬 跑团进行中" : "🛠 备团中")) + '</span>';
  if (kpMode) {
    var n = roster().length;
    s += '<span class="dim">在册调查员 <b>' + n + '</b> 张 · ' + (run ? "开团中：KP 落账，PL 仅改随身物品/武器" : "备团期：PL 可自由建卡与改值") + '</span>';
  } else if (!canAct()) {
    s += '<span class="dim">只读观摩 · 共 ' + state.investigators.length + ' 张在场调查员</span>';
  } else {
    var mine = myInv(), teamN = state.investigators.filter(function (i) { return !isLocalInv(i); }).length;
    s += '<span class="dim">' + (mine ? ('我的卡：<b>' + esc(invLabel(mine)) + '</b>' + (mine.onstage ? '（已上阵）' : '（未提交上阵）')) : '尚未建卡') +
      (teamN ? (' · 队友只读卡 ' + teamN + ' 张') : '') + '</span>';
  }
  bar.innerHTML = s;
  var btn = $("btnToggleRun"); if (btn && kpMode) btn.onclick = function(){ app.toggleRunning(); };
}
app.toggleRunning = function(){
  state.running = !state.running;
  logShow(state.running
    ? "🎬 KP 已开团：调查员属性 / 技能 / HP / MP 由 KP 维护，PL 只能改随身物品；PL 端的理智与幸运随 SanCheck / 🔥 燃运 变动并同步到 KP。"
    : "🛠 KP 已收团：回到备团模式，PL 可自由编辑自己的角色卡。");
  save();
  if (NET.online && NET.role === "kp") { NET.dirty = true; NET.lastKpSig = kpSig(); renderAll(); publishSnapshot(); }
  else renderAll();
  flashChip(state.running ? "已开团" : "已收团");
};
/* ---------- 团内时钟面板 ----------
   只有守密人这一端能推时间；玩家那边靠顶栏 chip 和每条记录上的金色时刻跟着看。
   推一次就写一条系统提示进共享对话，免得玩家不知道你把时间跳到了明天。 */
/* 认 “22:40”“22：40”“22点40”“22”，认不出来给 null——不猜这一句想说几点 */
function clockParse(s){
  var m = String(s == null ? "" : s).trim().match(/^(?:(\d{1,2})\s*[点时:：]\s*(\d{1,2})|(\d{1,2}))$/);
  if(!m) return null;
  if(m[1] == null){ var h0 = +m[3]; return (h0 >= 0 && h0 <= 23) ? h0*60 : null; }
  var h = +m[1], mi = +m[2];
  return (h >= 0 && h <= 23 && mi >= 0 && mi <= 59) ? h*60 + mi : null;
}
function renderClock(){
  var c = clock(), chip = $("clockChip");
  if(chip){
    chip.style.display = c.on ? "" : "none";
    chip.textContent = c.on ? "🕘 团内 " + clockText(c.t) : "";
    chip.title = c.on ? (isKpSide() ? "团内时钟：在「掷骰 · 检定」页推时间" : "团内时钟：守密人在推，你这边跟着看") : "";
  }
  var box = $("clockCtl"), hint = $("clockHint");
  if(!box || !hint) return;
  var keep = $("ckSet") ? $("ckSet").value : "";
  if(MODE !== "kp"){ box.innerHTML = ""; hint.innerHTML = ""; return; }
  if(!c.on){
    box.innerHTML = '<button onclick="app.clockEnable()">🕘 开启团内时钟</button>' +
      '<span class="dim">开场时刻</span><input id="ckSet" style="width:82px" placeholder="22:40">' +
      '<span class="dim">写 22:40 / 22点40 / 22 都行，留空按 18:00 起算。</span>';
    hint.innerHTML = '不开启就一切照旧：记录、顶栏、导出都不多这一列。开启之后，<b>新产生</b>的每条跑团记录都带上团内时刻，导出 txt 里写成 <span class="mono">【22:40 · 阿卡姆旧教堂】</span>（地点取这条自己挂的索引，没挂就只有时刻）；顶栏会出现一枚时钟，开时钟以前的旧记录不回填。';
    var s0 = $("ckSet"); if(s0) s0.value = keep;
    return;
  }
  box.innerHTML = '<span class="chip" style="cursor:default">🕘 ' + clockText(c.t) + '</span>' +
    '<button class="sm ghost" onclick="app.clockStep(-10)">−10分</button>' +
    '<button class="sm" onclick="app.clockStep(10)">+10分</button>' +
    '<button class="sm" onclick="app.clockStep(30)">+30分</button>' +
    '<button class="sm" onclick="app.clockStep(60)">+1小时</button>' +
    '<button class="sm" onclick="app.clockStep(180)">+3小时</button>' +
    '<button class="sm" onclick="app.clockMorning()">跳到明早 8:00</button>' +
    '<span class="dim">直接改为</span><input id="ckSet" style="width:82px" placeholder="' + clockText(c.t) + '">' +
    '<button class="sm ghost" onclick="app.clockSet()">设定</button>' +
    '<button class="sm ghost" onclick="app.clockDisable()">关闭时钟</button>';
  hint.innerHTML = '现在 <b>' + clockText(c.t) + '</b>。往后每条记录按这个时刻打戳，推完时间玩家那端约 1.5 秒跟上（顶栏和每条记录都看得见）。关闭时钟只是不再打戳，已经打上戳的记录保留。';
  var s1 = $("ckSet"); if(s1) s1.value = keep;
}
/* 时间落定：先改 t，再写这条提示（这条自己也带上新时刻的戳），然后一次性重画并推给对方 */
function clockPush(to){
  var c = clock();
  if(to === c.t){ flashChip("团内时间没变"); return; }
  var from = c.t;
  c.t = Math.max(0, Math.round(to));
  logShow("⏳ 团内时间 " + clockText(from) + " → " + clockText(c.t));
  save(); renderAll();
  if(NET.online && NET.role === "kp"){ NET.dirty = true; NET.lastKpSig = kpSig(); publishSnapshot(); }
}
app.clockEnable = function(){
  if(MODE !== "kp") return;
  var el = $("ckSet"), raw = el ? String(el.value || "").trim() : "";
  var hm = clockParse(raw);
  if(raw && hm == null){ flashChip("开场时刻看不懂：写 22:40 这样", true); return; }
  var c = clock(); c.on = true; c.t = hm == null ? 18*60 : hm;
  logShow("⏳ 团内时钟开启，现在 " + clockText(c.t) + "：之后的记录都带上团内时刻。");
  save(); renderAll();
  if(NET.online && NET.role === "kp"){ NET.dirty = true; NET.lastKpSig = kpSig(); publishSnapshot(); }
  flashChip("团内时钟已开启");
};
app.clockDisable = function(){
  if(MODE !== "kp") return;
  var c = clock(); if(!c.on) return;
  logShow("⏳ 团内时钟已关闭（停在 " + clockText(c.t) + "）：之后的记录不再带团内时刻，已经打上戳的保留。");
  c.on = false;
  save(); renderAll();
  if(NET.online && NET.role === "kp"){ NET.dirty = true; NET.lastKpSig = kpSig(); publishSnapshot(); }
  flashChip("团内时钟已关闭");
};
app.clockStep = function(min){
  if(MODE !== "kp" || !clockOn()) return;
  var c = clock(); clockPush(c.t + (+min || 0));
};
app.clockMorning = function(){
  if(MODE !== "kp" || !clockOn()) return;
  var c = clock();
  clockPush((Math.floor(c.t/1440) + 1)*1440 + 8*60);
};
app.clockSet = function(){
  if(MODE !== "kp" || !clockOn()) return;
  var el = $("ckSet"), raw = el ? String(el.value || "").trim() : "";
  var hm = clockParse(raw);
  if(hm == null){ flashChip("要改成的时刻看不懂：写 22:40 这样", true); return; }
  var c = clock();
  clockPush(Math.floor(c.t/1440)*1440 + hm);
};
/* 顶栏那枚时钟：点一下回到「掷骰 · 检定」页看面板（玩家端没有面板，只是把这一页叫出来，时钟在每条记录上都看得见） */
app.clockChipClick = function(){
  if (!clockOn()) return;
  switchTab("dice");
  if (MODE === "kp") { var el = $("clockCtl"); if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }
};
app.charField = function(id,field,val){ var inv=findInv(id); if(inv){ inv[field]=val; save(); } };
/* 名字框跟着字数变宽，长名字不用聚焦后横向滚动才看完 */
app.invNameWidth = function(el){ el.style.width = Math.max(120, Math.min(360, el.value.length * 17 + 34)) + "px"; };
/* 调查员名就地改：备团期归卡主自己，开团后归 KP；改完把导航、检定下拉、花名册一起刷新并推给对方 */
app.renameInv = function(id, val){
  var inv = findInv(id); if(!inv) return;
  var name = String(val || "").trim();
  var editable = (MODE === "kp") || (!state.running && isOwnInv(inv));
  if (!editable) { flashChip(state.running ? "跑团中只有 KP 可以改调查员的名字" : "队友的卡只读：请让卡主在自己端改", true); renderChars(); return; }
  if (!name) { flashChip("调查员名字不能为空", true); renderChars(); return; }
  if (inv.name === name) return;
  inv.name = name;
  save(); renderChars(); renderSanPanel(); fillInvestigatorSelects(); renderDmgQuick(); updateActiveChip(); renderNetPublic(); publishNow();
  flashChip("已改名为 " + name);
};
app.charAttrNum = function(id,field,val){ var inv=findInv(id); if(inv){ inv[field]=+val||0; save(); renderChars(); } };
app.charAttr = function(id,path,val){ var inv=findInv(id); if(inv){ var oldPow=+inv.attributes.pow, oldLuck=+inv.attributes.luck; inv.attributes[path]=clamp(+val||0,0,99); if(path==="pow") sanFollowPow(inv,oldPow); if(path==="luck") luckFollowBase(inv,oldLuck); ensureCur(inv); save(); renderChars(); renderSanPanel(); } };
app.charSkill = function(id,name,val){ var inv=findInv(id); if(inv){ inv.skills[name]=clamp(+val||0,0,999); save(); fillSkillSelect(); } };
app.renameSkill = function(id,oldName,newName){ var inv=findInv(id); if(!inv||oldName===newName) return; var v=inv.skills[oldName]; delete inv.skills[oldName]; inv.skills[newName]=v; save(); renderChars(); fillSkillSelect(); };
/* 新增一行空白技能：名称与数值都在卡上直接改，不需要弹窗 */
app.charAddSkill = function(id){
  var inv=findInv(id); if(!inv) return;
  var base="新技能 (New Skill)", name=base, n=2;
  while(inv.skills[name]!=null){ name=base+" "+n; n++; }
  inv.skills[name]=5; ensureCur(inv); save(); renderChars(); fillSkillSelect();
  var host=$("charList"), row=null;
  if(host){ var ins=host.querySelectorAll(".skillrow input"); for(var i=0;i<ins.length;i++){ if(ins[i].value===name){ row=ins[i]; break; } } }
  if(row){ row.focus(); row.select(); }
  flashChip("已加一行技能："+name);
};
app.charDelSkill = function(id,name){
  var inv=findInv(id); if(!inv) return;
  if(inv.skills[name]==null){ flashChip("卡上没有这条技能",true); return; }
  ui.ask("删除技能「"+name+"」？", { title:"删除技能", icon:"🗑", ok:"删除", danger:true,
    tip:"该卡的检定下拉框也会一起少一项；重新「＋ 技能」可以再加回来。" }).then(function(yes){
    if(!yes) return;
    delete inv.skills[name]; save(); renderChars(); fillSkillSelect(); renderSanPanel();
    flashChip("已删除技能 "+name);
  });
};
app.checkSkillInline = function(id,skill){
  if(isKpSide()){ flashChip("KP 端不鉴定调查员：检定页那一栏只鉴定 NPC 的数值与技能", true); return; }
  var inv=findInv(id); if(!inv) return; state.active=id; save();
  switchTab("dice"); fillInvestigatorSelects(); fillSkillSelect();
  var sel=$("dcSkill"); var val="skill:"+skill;
  for(var i=0;i<sel.options.length;i++){ if(sel.options[i].value.indexOf(val+"|")===0){ sel.selectedIndex=i; break; } }
  $("dcTarget").value = inv.skills[skill]; if($("dcMod"))$("dcMod").value=0; $("dcDesc").value = inv.name+" · "+skill;
  syncTargetFromSkill(true);
  updateActiveChip();
};
function findInv(id){ return state.investigators.filter(function(a){return a.id===id;})[0]; }

/* ============================================================
   SAN PANEL (current investigator)
   ============================================================ */
/* 跑团中 PL 端不能手动改任何数值：理智 / 幸运当前值只会被机制（SanCheck、🔥 燃运）改动，改动照样同步给 KP */
function curEditable(inv){ return MODE === "kp" || (!state.running && inv.owner === NET.id); }
function curLockTip(){ return "跑团中数值由 KP 落账；理智与幸运只随 SanCheck / 🔥 燃运 自动变动"; }
function renderSanPanel(){
  var host = $("sanPanel"); var inv = activeInv();
  if(!inv){ host.innerHTML='<div class="empty">尚未选择当前调查员。</div>'; return; }
  var dv = derived(inv);
  var canCur = curEditable(inv);
  var lockCur = canCur ? '' : ' disabled title="' + curLockTip() + '"';
  var lockSan = (MODE === "kp") ? '' : ' disabled title="只有 KP 可以手动增减理智"';
  function bar(cls,cur,max){ var pct = max>0?clamp(cur/max*100,0,100):0; return '<div class="bar '+cls+'"><i style="width:'+pct+'%"></i></div>'; }
  host.innerHTML =
    /* 死了只报「名字（已死亡）」：概念/职业不再跟在后缀后面，否则读起来像工具判了个「已死亡的诗人」 */
    '<div style="font-size:16px;margin-bottom:6px'+(invDead(inv)?';color:#e08a7c':'')+'">'+invLabel(inv)+(invDead(inv)?'':' <span class="dim">'+esc(inv.concept)+' · '+esc(inv.occupation)+'</span>')+'</div>'+
    '<label>SAN '+inv.san.cur+' / 99 <span class="dim">（今日已掉 '+(+inv.sanDayLoss||0)+' / 不定性阈值 '+Math.max(1,Math.floor((inv.sanDayStart!=null?inv.sanDayStart:inv.san.cur)/5))+'）</span></label>'+bar("sanbar",inv.san.cur,99)+
    '<label>HP '+inv.hp.cur+' / '+dv.hpMax+' <span class="dim">（重伤阈值 ≥ '+dv.majorWound+'）</span></label>'+bar("hpbar",inv.hp.cur,dv.hpMax)+
    '<label>MP '+inv.mp.cur+' / '+dv.mpMax+'</label>'+bar("mpbar",inv.mp.cur,dv.mpMax)+
    '<label>幸运 '+inv.luck.cur+' / 基础 '+dv.luckMax+'</label>'+bar("luckbar",inv.luck.cur,dv.luckMax)+
    '<div class="row tight" style="margin-top:12px">'+
      '<div><label>SAN</label><input type="number" value="'+inv.san.cur+'"'+lockSan+' onchange="app.setCur(\'san\',this.value)"></div>'+
      '<div><label>HP</label><input type="number" value="'+inv.hp.cur+'"'+lockCur+' onchange="app.setCur(\'hp\',this.value)"></div>'+
      '<div><label>MP</label><input type="number" value="'+inv.mp.cur+'"'+lockCur+' onchange="app.setCur(\'mp\',this.value)"></div>'+
      '<div><label>幸运 当前</label><input type="number" value="'+inv.luck.cur+'"'+lockCur+' onchange="app.setCur(\'luck\',this.value)"></div>'+
      '<div style="max-width:80px"><label>MOV</label><input type="number" value="'+inv.mov+'"'+lockCur+' onchange="app.setCur(\'mov\',this.value)"></div>'+
    '</div>'+
    (canCur ? '' : '<div class="dim" style="margin-top:8px">🎬 跑团中：这一屏的数值由 KP 落账（手动改不了）。你的<b>理智</b>与<b>幸运</b>仍会因为 SanCheck、🔥 燃运 而自己变动，并实时同步给 KP。</div>')+
    '<div class="chips" style="margin-top:14px'+(canCur?'':';opacity:.55')+'">'+
      '<span class="chip '+(inv.status.tempInsane?'on':'')+'" onclick="app.setStatus(\'tempInsane\','+(!inv.status.tempInsane)+')">临时疯狂</span>'+
      '<span class="chip '+(inv.status.indInsane?'on':'')+'" onclick="app.setStatus(\'indInsane\','+(!inv.status.indInsane)+')">长期疯狂</span>'+
      '<span class="chip '+(inv.status.seriousWound?'on':'')+'" onclick="app.setStatus(\'seriousWound\','+(!inv.status.seriousWound)+')">重伤</span>'+
    '</div>'+
    /* 生死单独一行、不跟着数值一起变淡：跑团中 PL 也得一眼看见自己死没死 */
    '<div class="chips" style="margin-top:8px">'+
      '<span class="chip '+(inv.status.dead?'on dead':'')+'" title="'+(isKpSide()?'死亡由你（KP）标记；标了之后所有记录里的名字都会带上「（已死亡）」，再点一次取消':'死亡只有 KP 能标记；这一条会跟着名字出现在检定、伤害、对话署名和导出的日志里')+'" onclick="app.setStatus(\'dead\','+(!inv.status.dead)+')">'+(inv.status.dead?'已死亡':'死亡')+'</span>'+
      '<span class="dim" style="align-self:center">'+(isKpSide()?(inv.status.dead?'他的名字在检定、伤害、对话署名和导出日志里都会带上「（已死亡）」':'点一下就判他死了；HP=0 只是昏迷，不会自动算死'):(inv.status.dead?'KP 已判你死亡：记录里的名字都带「（已死亡）」':'死亡由 KP 判定，这一格你只读'))+'</span>'+
    '</div>'+
    '<div style="margin-top:12px"><label>状态备注</label><textarea'+lockCur+' onchange="app.setMeta(\'statusNotes\',this.value)">'+esc(inv.status.notes)+'</textarea></div>'+
    '<div class="row" style="margin-top:10px">'+
      '<div class="kp-only"><label>恢复 1d6 SAN（整备期）</label><button class="sm ghost" onclick="app.recoverSan()">掷恢复</button></div>'+
      '<div class="kp-only"><label>按 POW 重算初始 SAN（当前 '+inv.san.cur+'）</label><button class="sm ghost" onclick="app.recalcSan()">重算为 '+dv.sanInit+'</button></div>'+
      '<div class="kp-only"><label>新的一天 / 重置单日掉 SAN 计数</label><button class="sm ghost" onclick="app.resetDailySan()">重置今日计数</button></div>'+
    '</div>';
  updateActiveChip();
}
function kpOnly(what){ if(MODE === "kp") return true; flashChip("只有 KP 可以" + what, true); return false; }
app.recoverSan = function(){ var inv = activeInv(); if(!inv)return; if(!kpOnly("改动理智")) return; var r=rollExpr("1d6"); inv.san.cur=clamp(inv.san.cur+r.total,0,99); logAdd("san",invLabel(inv)+" 恢复 SAN +"+r.total+"（"+r.detail+"），→ "+inv.san.cur); save(); renderSanPanel(); fillSkillSelect(); publishNow(); };
/* 老卡的 SAN 是按错误公式生成的，用这个按“初始 SAN = POW”一次性纠正 */
app.recalcSan = function(){
  var inv = activeInv(); if(!inv)return; if(!kpOnly("重算理智")) return;
  var dv = derived(inv), before = inv.san.cur;
  if(before === dv.sanInit){ flashChip("理智已经等于 POW（"+dv.sanInit+"），无需重算"); return; }
  ui.ask("把「"+invPlain(inv)+"」的理智从 "+before+" 重算为初始值 = POW "+dv.sanInit+" ？",
    { title:"按 POW 重算理智", icon:"🧠", ok:"重算", danger:true,
      tip:"跑团中已经掉过的理智会被这个值覆盖，一般只在新团或纠错时用。" }).then(function(yes){
    if(!yes) return;
    inv.san.cur = dv.sanInit;
    logAdd("san", invLabel(inv)+" 按 POW 重算初始 SAN："+before+" → "+inv.san.cur);
    save(); renderSanPanel(); renderChars(); fillSkillSelect(); publishNow();
    flashChip("已重算："+before+" → "+inv.san.cur);
  });
};

/* ============================================================
   SCENARIO
   ============================================================ */
app.setMod = function(field){ state.scenario.title=$("scTitle").value; save(); flashChip("已保存"); logShow("剧本标题："+esc($("scTitle").value)); };
function renderScenario(){ $("scTitle").value = state.scenario.title||""; renderPubFormulas(); renderLocations(); renderClues(); renderNpcs(); }

/* ============================================================
   KP 公开公式（一键成组精确公开 + 预设内部关联，绝不额外公开公式外内容）
   ============================================================ */
var PF_UI = { open: false };
function pfEnsure() {
  state.scenario = state.scenario || {};
  if (!Array.isArray(state.scenario.pubFormulas)) state.scenario.pubFormulas = [];
  return state.scenario.pubFormulas;
}
function pfFind(fid) {
  return pfEnsure().filter(function (f) { return f && f.id === fid; })[0] || null;
}
function pfItemInfo(it) {
  if (!it || !it.id) return { ok: false, kind: "条目", icon: "•", name: "（已删除）", isPub: false };
  var sc = state.scenario || {};
  if (it.t === "l") {
    var l = findIn(sc.locations || [], it.id);
    return { ok: !!l, kind: "地点", icon: "📍", name: (l && l.name) || "（已删除地点）", isPub: !!(l && l.revealed) };
  }
  if (it.t === "c") {
    var c = findIn(sc.clues || [], it.id);
    return { ok: !!c, kind: "线索", icon: "🔎", name: (c && c.title) || "（已删除线索）", isPub: !!(c && c.revealed) };
  }
  if (it.t === "n") {
    var n = findIn(sc.npcs || [], it.id);
    var st = kpRefTargetStatus("n", it.id);
    return { ok: !!n, kind: "NPC", icon: "👤", name: n ? ((n.name || "无名 NPC") + npcHtag(n)) : "（已删除 NPC）", isPub: !!(n && st.isPub) };
  }
  return { ok: false, kind: "条目", icon: "•", name: "（已删除）", isPub: false };
}
function pfPlanFor(f) {
  if (window.COC_MAP && typeof window.COC_MAP.planPubFormula === "function") {
    return window.COC_MAP.planPubFormula(state.scenario || {}, f);
  }
  return { locsToReveal: [], cluesToReveal: [], npcsToReveal: [], skippedNpcs: [], alreadyPublicCount: 0 };
}
function pfEligibleLocsForFormula(f) {
  var sc = state.scenario || {};
  var inFormula = {};
  (f.items || []).forEach(function (it) { if (it && it.t === "l" && it.id) inFormula[it.id] = true; });
  return (sc.locations || []).filter(function (l) { return l && (l.revealed || inFormula[l.id]); }).map(function (l) {
    return { id: l.id, name: l.name || "无名地点", tag: l.revealed ? "已公开" : "本公式内" };
  });
}
function renderPubFormulas() {
  var card = $("pubFormulaCard");
  if (!card) return;
  if (!isKpSide()) { card.style.display = "none"; return; }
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

  var host = $("pfList");
  if (!host || !PF_UI.open) return;
  if (!list.length) {
    host.innerHTML = '<div class="empty">暂无公开公式，点击上方「+ 新建公式」开始配置。</div>';
    return;
  }
  var pick = pickProj(null);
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
              pickOptHtml(pick, '<option value="">+ 添加 地点 / 线索 / NPC 到本公式…</option>') +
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
app.pfTogglePanel = function () {
  if (!isKpSide()) return;
  PF_UI.open = !PF_UI.open;
  renderPubFormulas();
};
app.pfAdd = function () {
  if (!isKpSide()) return;
  var list = pfEnsure();
  var f = { id: "pf_" + uid(), name: "公开公式 " + (list.length + 1), note: "", open: true, items: [], links: [] };
  list.push(f);
  PF_UI.open = true;
  save(); renderPubFormulas();
  focusRowName("pfcard_" + f.id);
};
app.pfDel = function (fid) {
  if (!isKpSide()) return;
  var f = pfFind(fid); if (!f) return;
  ui.ask("删除公开公式「" + (f.name || "未命名公式") + "」？", { title: "删除公开公式", icon: "🗑", ok: "删除", danger: true,
    tip: "仅删除这条公式配置，不会影响剧本里已有的地点、线索、NPC 与引用。" }).then(function (yes) {
    if (!yes) return;
    state.scenario.pubFormulas = pfEnsure().filter(function (x) { return x && x.id !== fid; });
    save(); renderPubFormulas();
    flashChip("已删除公开公式");
  });
};
app.pfToggleOpen = function (fid) {
  if (!isKpSide()) return;
  var f = pfFind(fid); if (!f) return;
  f.open = (f.open === false);
  save(); renderPubFormulas();
};
app.pfField = function (fid, k, v) {
  if (!isKpSide()) return;
  var f = pfFind(fid); if (!f) return;
  f[k] = String(v || "");
  save(); renderPubFormulas();
};
app.pfAddItem = function (fid, rawVal) {
  if (!isKpSide() || !rawVal) return;
  var f = pfFind(fid); if (!f) return;
  var p = String(rawVal).split(":");
  var t = p[0], id = p[1];
  if (!/^(l|c|n)$/.test(t) || !id) return;
  f.items = Array.isArray(f.items) ? f.items : [];
  if (f.items.some(function (x) { return x && x.t === t && x.id === id; })) {
    flashChip("该条目已在公式中");
    return;
  }
  f.items.push(t === "n" ? { t: t, id: id, locId: "" } : { t: t, id: id });
  save(); renderPubFormulas();
};
app.pfDelItem = function (fid, idx) {
  if (!isKpSide()) return;
  var f = pfFind(fid); if (!f || !Array.isArray(f.items) || !f.items[idx]) return;
  var rem = f.items.splice(idx, 1)[0];
  if (rem && Array.isArray(f.links)) {
    f.links = f.links.filter(function (lk) {
      if (!lk) return false;
      var hitFrom = (lk.fromT === rem.t && lk.fromId === rem.id);
      var hitTo = (lk.toT === rem.t && lk.toId === rem.id);
      return !hitFrom && !hitTo;
    });
  }
  save(); renderPubFormulas();
};
app.pfSetNpcLoc = function (fid, idx, locId) {
  if (!isKpSide()) return;
  var f = pfFind(fid); if (!f || !Array.isArray(f.items) || !f.items[idx]) return;
  f.items[idx].locId = String(locId || "");
  save(); renderPubFormulas();
};
app.pfAddLink = function (fid) {
  if (!isKpSide()) return;
  var f = pfFind(fid); if (!f) return;
  var fromVal = ($("pf_from_" + fid) || {}).value || "";
  var toVal = ($("pf_to_" + fid) || {}).value || "";
  var dirVal = ($("pf_dir_" + fid) || {}).value || "one";
  var pubVal = ($("pf_pub_" + fid) || {}).value !== "0";
  if (!fromVal || !toVal) { flashChip("请先选择起点条目和终点条目", true); return; }
  if (fromVal === toVal) { flashChip("起点和终点不能是同一个条目", true); return; }
  var fa = fromVal.split(":"), ta = toVal.split(":");
  f.links = Array.isArray(f.links) ? f.links : [];
  var dup = f.links.some(function (lk) {
    return lk && lk.fromT === fa[0] && lk.fromId === fa[1] && lk.toT === ta[0] && lk.toId === ta[1];
  });
  if (dup) { flashChip("该条关联已在公式中", true); return; }
  f.links.push({ fromT: fa[0], fromId: fa[1], toT: ta[0], toId: ta[1], pub: pubVal, bidir: dirVal === "both" });
  save(); renderPubFormulas();
  flashChip("已添加公式内关联");
};
app.pfToggleLinkPub = function (fid, idx) {
  if (!isKpSide()) return;
  var f = pfFind(fid); if (!f || !Array.isArray(f.links) || !f.links[idx]) return;
  f.links[idx].pub = (f.links[idx].pub === false);
  save(); renderPubFormulas();
};
app.pfToggleLinkBidir = function (fid, idx) {
  if (!isKpSide()) return;
  var f = pfFind(fid); if (!f || !Array.isArray(f.links) || !f.links[idx]) return;
  f.links[idx].bidir = !f.links[idx].bidir;
  save(); renderPubFormulas();
};
app.pfDelLink = function (fid, idx) {
  if (!isKpSide()) return;
  var f = pfFind(fid); if (!f || !Array.isArray(f.links)) return;
  f.links.splice(idx, 1);
  save(); renderPubFormulas();
};
app.pfRun = function (fid) {
  if (!isKpSide()) return;
  var f = pfFind(fid); if (!f) return;
  var plan = pfPlanFor(f);
  var revCount = 0;
  plan.locsToReveal.forEach(function (x) { if (revealLocCore(x.id, { silent: true })) revCount += 1; });
  plan.cluesToReveal.forEach(function (x) { if (revealClueCore(x.id, { silent: true })) revCount += 1; });
  plan.npcsToReveal.forEach(function (x) {
    if (x.locId) {
      publishNpcAtCore(x.id, x.locId, { silent: true });
      revCount += 1;
    }
  });
  var linkCount = (window.COC_MAP && typeof window.COC_MAP.applyFormulaLinks === "function")
    ? window.COC_MAP.applyFormulaLinks(state.scenario || {}, f)
    : 0;
  if (revCount || linkCount) {
    save(); renderAll(); publishNow();
  }
  var nm = f.name || "公开公式";
  var warn = plan.skippedNpcs.length
    ? ("（跳过 " + plan.skippedNpcs.length + " 名无可用地点的 NPC，避免额外公开公式外地点）")
    : "";
  if (revCount || linkCount) {
    var parts = [];
    if (revCount) parts.push("新公开 " + revCount + " 项");
    if (linkCount) parts.push("建立/同步 " + linkCount + " 条关联");
    flashChip("⚡ 公式「" + nm + "」已执行：" + parts.join("、") + warn);
  } else if (plan.skippedNpcs.length) {
    flashChip("公式「" + nm + "」未公开新条目：" + plan.skippedNpcs.map(function (x) { return x.name; }).join("、") + " 所在地点不在公式内且未公开", true);
  } else {
    flashChip("⚡ 公式「" + nm + "」中的内容与关联均已生效");
  }
};
function scnProj(){ var sc=state.scenario||{}; return { clues: sc.clues||[], locations: sc.locations||[], npcs: sc.npcs||[] };
}
/* ---- 下拉框候选的公开状态 ----
   地点 / 线索看 revealed；NPC 没有全局开关，他在“某个已公开地点”露过脸才算公开。
   给了 ctxLocId 就只看这一个地点——同一个 NPC 可以在 A 大厅露面、在 B 书房仍然藏着。 */
function npcPublicAt(n, locId, revLoc) {
  return (n.appear || []).some(function (a) { return a.loc === locId && a.visible && revLoc[a.loc]; });
}
function pickProj(ctxLocId) {
  var sc = state.scenario || {}, revLoc = {};
  (sc.locations || []).forEach(function (l) { if (l.revealed) revLoc[l.id] = 1; });
  return {
    n: (sc.npcs || []).map(function (n) {
      return { id: n.id, name: n.name, hrole: n.hrole, hpub: !!n.hpub, pub: ctxLocId ? npcPublicAt(n, ctxLocId, revLoc)
                                                    : (n.appear || []).some(function (a) { return a.visible && revLoc[a.loc]; }) };
    }),
    l: (sc.locations || []).map(function (l) { return { id: l.id, name: l.name, pub: !!l.revealed }; }),
    c: (sc.clues || []).map(function (c) { return { id: c.id, name: c.title, pub: !!c.revealed }; })
  };
}
/* PL 的“我的标注”下拉走 publicProject 投影（条目只有 id/名字，属性与机密早被剥掉），
   KP 走本机全量；两边都按“已公开排前面 + 未公开标注”同一套规则出候选 */
function pubPick(p, ctxLocId) {
  if (isKpSide()) return pickProj(ctxLocId);
  return { n: (p.npcs || []).map(function (x) { return { id: x.id, name: x.name, hrole: x.hrole, hpub: !!x.hrole, pub: true }; }),
           l: (p.locations || []).map(function (x) { return { id: x.id, name: x.name, pub: true }; }),
           c: (p.clues || []).map(function (x) { return { id: x.id, name: x.title, pub: true }; }) };
}
/* 已公开的排前面；玩家端把没公开的整条从候选里剔掉，机密内容连名字都不出现 */
function pickOptHtml(p, blank) {
  var all = isKpSide();
  var s = blank || "";
  [["NPC", "n"], ["地点", "l"], ["线索", "c"]].forEach(function (g) {
    var list = (p[g[1]] || []).filter(function (x) { return all || x.pub; });
    var pub = list.filter(function (x) { return x.pub; }), sec = list.filter(function (x) { return !x.pub; });
    if (!list.length) return;
    s += '<optgroup label="' + g[0] + '">';
    pub.concat(sec).forEach(function (x) { s += '<option value="' + g[1] + ':' + x.id + '">' + esc(x.name || "（无名）") + npcHtag(x) + (x.pub ? "" : " ·未公开") + "</option>"; });
    s += "</optgroup>";
  });
  return s;
}
/* 内部公开辅助（不弹级联确认框，供顺带公开与各公开入口复用） */
function revealLocCore(id, opts) {
  opts = opts || {};
  var l = findIn(state.scenario.locations || [], id);
  if (!l || l.revealed) return false;
  l.revealed = true;
  l.visibleTo = [];
  l.pubAt = Date.now();
  var who = (state.scenario.npcs || []).filter(function (n) {
    return (n.appear || []).some(function (a) { return a.visible && a.loc === id; });
  });
  var withTxt = "";
  if (who.length) withTxt = " · 这里出现了：" + who.map(function (n) { return "「" + esc(n.name || "无名 NPC") + npcHtag(n) + "」"; }).join("、");
  logShow("展示了你们可以前往的地点：" + esc(l.name || "（无名）") + imgNote(l) + withTxt);
  if (!opts.silent) { save(); renderLocations(); renderPool(); publishNow(); }
  return true;
}
function revealClueCore(id, opts) {
  opts = opts || {};
  var c = findIn(state.scenario.clues || [], id);
  if (!c || c.revealed) return false;
  c.revealed = true;
  c.visibleTo = [];
  c.pubAt = Date.now();
  logShow("展示了线索《" + esc(c.title || "（无名）") + "》" + imgNote(c));
  if (!opts.silent) { save(); renderClues(); renderPool(); publishNow(); }
  return true;
}
function publishNpcAtCore(nid, lid, opts) {
  opts = opts || {};
  var sc = state.scenario || {};
  var n = findIn(sc.npcs || [], nid), l = findIn(sc.locations || [], lid);
  if (!n || !l) return "";
  if (!l.revealed) revealLocCore(lid, { silent: true });
  n.appear = n.appear || [];
  var a = n.appear.filter(function (x) { return x.loc === lid; })[0];
  if (!a) { a = { loc: lid, visible: false }; n.appear.push(a); }
  if (!a.visible) {
    a.visible = true;
    logShow(npcSeenNote(n, true, [l.name]));
  }
  if (!opts.silent) { save(); renderLocations(); renderNpcs(); renderPool(); publishNow(); }
  return "「" + (n.name || "无名 NPC") + npcHrole(n) + "」已在「" + (l.name || "无名地点") + "」公开露面";
}
/* NPC 在某个地点露面：地点没公开先公开地点，没分配过就先分配，再点可见，最后汇总检查是否需要顺带公开引用目标 */
function publishNpcAt(nid, lid) {
  var sc = state.scenario || {};
  var n = findIn(sc.npcs || [], nid), l = findIn(sc.locations || [], lid);
  if (!n || !l) return "";
  var locWasRev = !!l.revealed;
  var npcWasPub = kpRefTargetStatus("n", nid).isPub;
  var msg = publishNpcAtCore(nid, lid);
  var newly = [];
  if (!locWasRev) newly.push({ t: "l", id: lid, ctxLocId: lid });
  if (!npcWasPub) newly.push({ t: "n", id: nid, ctxLocId: lid });
  if (newly.length) {
    kpPromptCascadeForRevealed(newly, {
      sourceLabel: (n.name || "无名 NPC") + npcHtag(n),
      ctxLocId: lid
    });
  }
  return msg;
}
/* KP 跳转引用与顺带公开确认：
   - 一次弹窗（新建引用）与二次弹窗（顺带公开未公开目标）采用同一套三选确认：取消 / 🔒 暂不公开（仅KP）/ 👁 公开给PL；
   - 已经公开过的内容（isPub === true）自动跳过，绝不重复弹出；
   - 仅遍历 pub !== false 的公开引用，严格尊重已设为 🔒 暂不公开的引用。 */
function kpRefTargetStatus(t, id) {
  var sc = state.scenario || {};
  if (t === "l") {
    var l = findIn(sc.locations, id);
    return { kind: "地点", name: (l && l.name) || "无名地点", isPub: !!(l && l.revealed) };
  }
  if (t === "c") {
    var c = findIn(sc.clues, id);
    return { kind: "线索", name: (c && c.title) || "无名线索", isPub: !!(c && c.revealed) };
  }
  if (t === "n") {
    var n = findIn(sc.npcs, id);
    var pub = !!(n && (n.appear || []).some(function (a) {
      if (!a || !a.visible) return false;
      var loc = findIn(sc.locations, a.loc);
      return !!(loc && loc.revealed);
    }));
    return { kind: "NPC", name: n ? ((n.name || "无名 NPC") + npcHtag(n)) : "无名 NPC", isPub: pub };
  }
  return { kind: "条目", name: String(id || ""), isPub: false };
}

function kpCollectCascadeTargets(seedRefs, opts) {
  if (window.COC_MAP && typeof window.COC_MAP.collectRefCascade === "function") {
    return window.COC_MAP.collectRefCascade(state.scenario || {}, seedRefs, opts);
  }
  return [];
}

function kpApplyCascadePublish(items) {
  var published = [];
  var list = Array.isArray(items) ? items : [];
  list.forEach(function (it) {
    if (it && it.t === "l" && revealLocCore(it.id, { silent: true })) published.push(it);
  });
  list.forEach(function (it) {
    if (it && it.t === "c" && revealClueCore(it.id, { silent: true })) published.push(it);
  });
  list.forEach(function (it) {
    if (it && it.t === "n" && it.locId) {
      var was = kpRefTargetStatus("n", it.id).isPub;
      publishNpcAtCore(it.id, it.locId, { silent: true });
      if (!was && kpRefTargetStatus("n", it.id).isPub) published.push(it);
    }
  });
  if (published.length) {
    save(); renderAll(); publishNow();
  }
  return published;
}

function kpFormatCascadeLines(items) {
  return (items || []).map(function (it) {
    return "• " + it.kind + "：" + it.name + (it.note ? (" " + it.note) : "");
  }).join("\n");
}

function kpConfirmCascadePublish(opts, onDecision) {
  var items = opts.items || [];
  if (!items.length) {
    if (typeof onDecision === "function") onDecision("none");
    return;
  }
  var heading = opts.heading || "已选择公开此跳转引用，但以下关联内容目前尚未公开：";
  var msg = heading + "\n\n" + kpFormatCascadeLines(items) + "\n\n是否将这些需要顺带公开的内容一并公开给玩家（PL）？";
  var tip = opts.tip || "说明：选「👁 一并公开给PL」会立即同步公开上述内容；选「🔒 暂不公开（仅KP）」则保持上述内容继续隐藏（引用照常保留）；之前已经公开过的内容不会重复弹出。";
  ui.choose(msg, {
    title: opts.title || "确认顺带公开关联内容",
    icon: "🔗",
    tip: tip,
    choices: [
      { label: "取消", value: null, cls: "ghost" },
      { label: "🔒 暂不公开（仅KP）", value: "private", cls: "ghost" },
      { label: "👁 一并公开给PL", value: "public", cls: "", primary: true }
    ]
  }).then(function (choice) {
    if (typeof onDecision === "function") onDecision(choice);
  });
}

function kpConfirmPublishExistingRef(opts, onApply) {
  var exclude = {};
  if (opts.sourceKey) exclude[opts.sourceKey] = true;
  var cascade = kpCollectCascadeTargets([{ t: opts.t, id: opts.id, ctxLocId: opts.ctxLocId || null }], {
    ctxLocId: opts.ctxLocId || null,
    excludeKeys: exclude
  });
  if (!cascade.length) {
    if (typeof onApply === "function") onApply([], []);
    return;
  }
  var info = kpRefTargetStatus(opts.t, opts.id);
  kpConfirmCascadePublish({
    heading: "即将公开引用「" + info.kind + "：" + info.name + "」，以下关联内容目前尚未公开：",
    items: cascade
  }, function (c2) {
    if (c2 === null) return;
    var published = (c2 === "public") ? kpApplyCascadePublish(cascade) : [];
    if (typeof onApply === "function") onApply(published, c2 === "private" ? cascade : []);
  });
}

function kpPromptCascadeForRevealed(itemsSeed, opts) {
  if (!isKpSide()) return;
  opts = opts || {};
  var sc = state.scenario || {};
  var exclude = Object.assign({}, opts.excludeKeys || {});
  var seeds = [];
  (itemsSeed || []).forEach(function (src) {
    if (!src || !src.t || !src.id) return;
    exclude[src.t + ":" + src.id] = true;
    var refs = (window.COC_MAP && typeof window.COC_MAP.itemPublicRefs === "function")
      ? window.COC_MAP.itemPublicRefs(sc, src.t, src.id)
      : [];
    refs.forEach(function (r) {
      seeds.push({ t: r.t, id: r.id, ctxLocId: r.ctxLocId || src.ctxLocId || opts.ctxLocId || null });
    });
  });
  if (!seeds.length) return;
  var cascade = kpCollectCascadeTargets(seeds, {
    ctxLocId: opts.ctxLocId || null,
    excludeKeys: exclude
  });
  if (!cascade.length) return;
  var srcLabel = opts.sourceLabel || "当前条目";
  kpConfirmCascadePublish({
    heading: "「" + srcLabel + "」已公开，其下已选公开的跳转引用还指向以下尚未公开的内容：",
    items: cascade,
    tip: "说明：选「👁 一并公开给PL」会立即把上述未公开内容一并公开；选「🔒 暂不公开（仅KP）」或「取消」则只公开当前条目，上述内容继续隐藏；之前已经公开过的内容不会重复弹出。"
  }, function (c2) {
    if (c2 === "public") {
      var published = kpApplyCascadePublish(cascade);
      var needsLoc = cascade.filter(function (x) { return x.needsLoc; });
      if (published.length) {
        flashChip("👁 已顺带公开 " + published.length + " 项关联内容给 PL" + (needsLoc.length ? "（另有未分配地点的 NPC 需手动分配）" : ""));
      } else if (needsLoc.length) {
        flashChip("有未分配地点的 NPC 无法直接露面，请先在 NPC 名册分配地点", true);
      }
    } else if (c2 === "private") {
      flashChip("🔒 已保留关联内容为暂不公开（仅 KP 可见）");
    }
  });
}

function kpConfirmAddRef(opts, onDecision) {
  var info = kpRefTargetStatus(opts.t, opts.id);
  var src = opts.sourceLabel || "当前条目";
  var msg = "为「" + src + "」建立跳转引用 → 「" + info.kind + "：" + info.name + "」\n\n是否将这条关联关系立即公开给玩家（PL）？";
  var tip = info.isPub
    ? "说明：目标条目已对玩家公开。选「👁 建立并公开给PL」会直接生效（不再重复弹窗）；选「🔒 暂不公开（仅KP）」可先隐藏这条关联关系。"
    : "说明：目标条目当前尚未公开。选「👁 建立并公开给PL」后，会再弹出一次相同确认框询问是否顺带公开目标内容；选「🔒 暂不公开（仅KP）」则仅 KP 可见。";
  ui.choose(msg, {
    title: "确认新增跳转引用",
    icon: "🔗",
    tip: tip,
    choices: [
      { label: "取消", value: null, cls: "ghost" },
      { label: "🔒 暂不公开（仅KP）", value: "private", cls: "ghost" },
      { label: "👁 建立并公开给PL", value: "public", cls: "", primary: true }
    ]
  }).then(function (choice) {
    if (choice === "private") {
      if (typeof onDecision === "function") onDecision(false, info, [], []);
      return;
    }
    if (choice !== "public") return;
    var exclude = {};
    if (opts.sourceKey) exclude[opts.sourceKey] = true;
    var cascade = kpCollectCascadeTargets([{ t: opts.t, id: opts.id, ctxLocId: opts.ctxLocId || null }], {
      ctxLocId: opts.ctxLocId || null,
      excludeKeys: exclude
    });
    if (!cascade.length) {
      if (typeof onDecision === "function") onDecision(true, info, [], []);
      return;
    }
    kpConfirmCascadePublish({
      heading: "已选择公开「" + src + " → " + info.kind + "：" + info.name + "」，以下关联内容目前尚未公开：",
      items: cascade
    }, function (c2) {
      if (c2 === null) return;
      var published = (c2 === "public") ? kpApplyCascadePublish(cascade) : [];
      if (typeof onDecision === "function") onDecision(true, info, published, c2 === "private" ? cascade : []);
    });
  });
}
function flushFields(host, upd){ host.querySelectorAll("[data-field]").forEach(function(el){ upd(el.getAttribute("data-id"), el.getAttribute("data-field"), el.value); }); }
/* 新建地点/线索/NPC 后把光标放到行首的名字框并选中默认名，直接打字就是改名 */
function focusRowName(rowId){ var el=$(rowId); if(!el) return; el.scrollIntoView({behavior:"smooth",block:"nearest"}); var f=el.querySelector(".row-name"); if(f){ f.focus(); f.select(); } }
/* 改名后不重绘整个列表（会打断输入），只把别处挂着这条的“索引跳转”小标签换上新名字 */
function refreshRefLabels(t, id, label){
  document.querySelectorAll("[data-jump]").forEach(function (el) {
    var p = el.getAttribute("data-jump").split("|");
    if (p.length !== 3 || p[1] !== t || p[2] !== id) return;
    var own = el.classList.contains("own");
    var kind = el.textContent.replace(/^✎\s*/, "").split("：")[0];
    var full = kind + "：" + (label || "（无名）");
    el.textContent = (own ? "✎ " : "") + full;
    el.setAttribute("title", full);
  });
}
function locChildren(id){ var sc=state.scenario; return (sc.locations||[]).filter(function(l){ return (l.parent||null) === (id||null); }); }
function locChain(id){ var sc=state.scenario, ids={}; (sc.locations||[]).forEach(function(l){ ids[l.id]=l; }); var out=[], seen={}, c=ids[id]; while(c){ if(seen[c.id]) break; seen[c.id]=1; out.unshift(c); c = c.parent ? ids[c.parent] : null; } return out; }
var LOCFocus = null;
function locCrumb(cur){
  var crumb = $("locCrumb"); if(!crumb) return;
  var s = '<span class="chip'+(cur?'':' on')+'" style="cursor:pointer" data-locenter="__root">🏠 顶层</span>';
  if (cur) locChain(cur.id).forEach(function(l, i, arr){
    s += '<span class="crumb-item"><span class="dim">/</span><span class="chip'+(i===arr.length-1?' on':'')+'" style="cursor:pointer" data-locenter="'+l.id+'">'+esc(l.name||"（无名）")+'</span></span>';
  });
  crumb.innerHTML = s;
  crumb.querySelectorAll("[data-locenter]").forEach(function(el){ el.onclick = function(){ var v=el.getAttribute("data-locenter"); app.locEnter(v==="__root"?null:v); }; });
}
function renderLocations(){
  var host=$("locList"); if(!host) return; var sc=state.scenario;
  if(!sc.locations){ sc.locations=(sc.scenes||[]).map(function(s){ return {id:uid(),parent:null,name:s.name,desc:s.desc||"",secret:"",refs:[],lines:[],revealed:false}; }); sc.scenes=[]; save(); }
  var locs=sc.locations, ids={};
  locs.forEach(function(l){ ids[l.id]=1; });
  if(LOCFocus && !ids[LOCFocus]) LOCFocus = null;
  var cur = LOCFocus ? locs.filter(function(l){ return l.id===LOCFocus; })[0] : null;
  var proj = scnProj();
  // breadcrumb
  locCrumb(cur);
  if (!cur) {
    var tops = locChildren(null);
    host.innerHTML = tops.length ? tops.map(locRow).join("") : '<div class="empty">还没有顶级地点。点下方"+ 添加顶级地点"开始搭建世界树。</div>';
  } else {
    var kids = locChildren(cur.id);
    host.innerHTML = nodeCard(cur) +
      '<h3 style="margin-top:14px">子地点 <span class="tag">'+kids.length+' 个</span></h3>' +
      (kids.length ? kids.map(locRow).join("") : '<div class="empty">此地点还没有子地点。点下方"+ 添加子地点"把它细分（门厅 / 二楼 / 庭院…）。</div>');
  }
  host.querySelectorAll("[data-field]").forEach(function(el){ el.onchange=function(){ var lid=el.getAttribute("data-id"), k=el.getAttribute("data-field"); app.updLoc(lid, k, el.value); if(k==="name"){ locCrumb(cur); renderNlComposer(); refreshRefLabels("l", lid, el.value); } }; });
  host.querySelectorAll("[data-act]").forEach(function(el){ el.onclick=function(){ var id=el.getAttribute("data-id"),a=el.getAttribute("data-act");
    if(a==="reveal") app.revealLoc(id); else if(a==="enter") app.locEnter(id); else if(a==="del") app.delLocation(id); }; });
  bindRefControls(host, renderLocations, function(){ flushFields(host, function(id,k,v){ app.updLoc(id,k,v); }); });
  bindLines(host);
  bindImgs(host);
  var act = $("locActions");
  if (act) {
    var pid = cur ? JSON.stringify(cur.id) : "null";
    var h = "";
    if (cur) h += '<button class="sm ghost" data-act="up">← 返回上级</button>';
    h += '<button class="sm" id="btnAddLoc">'+(cur?'+ 添加子地点':'+ 添加顶级地点')+'</button>';
    if (cur) h += '<button class="sm danger ghost" id="btnDelCurLoc">删除此地点</button>';
    h += '<div class="spacer"></div><button class="sm ghost" onclick="app.openLocDisplay()">展示地点 ▸</button>';
    act.innerHTML = h;
    var bA = $("btnAddLoc"); if (bA) bA.onclick = function(){ app.addLocation(cur?cur.id:null); };
    var bD = $("btnDelCurLoc"); if (bD) bD.onclick = function(){ app.delLocation(cur.id); };
    if (cur) { var upBtn = act.querySelector('[data-act="up"]'); if (upBtn) upBtn.onclick = function(){ app.locEnter(cur.parent||null); }; }
  }
}
function locHead(l, kids, open){
  return '<div class="head">'+
    (open ? '' : '<span class="chev" data-act="enter" data-id="'+l.id+'" title="点进去填描述、图片、索引">▸</span>')+
    '<input class="row-name" value="'+esc(l.name||"")+'" data-id="'+l.id+'" data-field="name" placeholder="地点名（点这里改名）" data-nametip="地点名">'+
    '<span class="chip'+(l.revealed?" on":"")+'" style="cursor:pointer" data-act="reveal" data-id="'+l.id+'">'+(l.revealed?"公开":"🔒机密")+'</span>'+
    (kids?'<span class="dim"> · '+kids+' 子地点</span>':'')+
    '<div class="spacer"></div>'+
    '<button class="sm danger ghost" data-act="del" data-id="'+l.id+'">×</button></div>';
}
/* 收起那一行的“看到了多少”：数量徽记 + 公开描述开头一小截，整行可点，点它就点进这个地点 */
function locBadgeTxt(l){
  var kids = locChildren(l.id).length, meta = [];
  if (l.map && l.map.imgId) meta.push("🗺 地图" + ((l.map.pins || []).length ? ("(" + l.map.pins.length + ")") : ""));
  if (kids) meta.push(kids + " 子地点");
  if ((l.imgs || []).length) meta.push(l.imgs.length + " 图");
  if ((l.refs || []).length) meta.push(l.refs.length + " 索引");
  if ((l.lines || []).length) meta.push(l.lines.length + " 话语");
  var txt = String(l.desc || "").replace(/\s+/g, " ").trim();
  return { meta: meta.join(" · "), full: txt, snip: txt ? esc(txt.slice(0, 30)) + (txt.length > 30 ? "…" : "") : "" };
}
function locSum(l){
  var b = locBadgeTxt(l);
  return '<div class="loc-sum" data-act="enter" data-id="'+l.id+'" title="点进去编辑这个地点的详细内容">'+
    (b.meta ? '<span class="dim">'+b.meta+'</span>' : '')+
    (b.snip ? '<span class="dim ellip" title="'+esc(b.full)+'">'+b.snip+'</span>' : '<span class="dim">（还没有公开描述）</span>')+
    '<span class="dim loc-in">点进去 ▸</span></div>';
}
function locRow(l){
  return '<div class="list-item locnode" id="locrow_'+l.id+'" data-id="'+l.id+'">'+
    locHead(l, locChildren(l.id).length, false) + locSum(l) + '</div>';
}
function visScopeHtml(kind, item){
  var pcs = roster().filter(function(i){ return !!i.owner; });
  var targets = Array.isArray(item.visibleTo) ? item.visibleTo : [];
  if (!item.revealed && !targets.length) {
    if (!pcs.length) return "";
    return '<div class="vis-scope"><span class="dim">定向给指定调查员（仅本人可见，OB/队友看不到）：</span>' +
      pcs.map(function(i){ return '<span class="chip" onclick="app.toggleTargetVis(\''+kind+'\',\''+item.id+'\',\''+i.owner+'\')">+ '+esc(invPlain(i))+'</span>'; }).join("") + '</div>';
  }
  return '<div class="vis-scope"><span class="dim">可见范围：</span>' +
    '<span class="chip'+(item.revealed && !targets.length ? ' on' : '')+'" onclick="app.clearTargetVis(\''+kind+'\',\''+item.id+'\')">全员公开</span>' +
    pcs.map(function(i){
      var on = targets.indexOf(i.owner) >= 0;
      return '<span class="chip'+(on ? ' on' : '')+'" onclick="app.toggleTargetVis(\''+kind+'\',\''+item.id+'\',\''+i.owner+'\')">'+(on?'🔒 仅 ':'+ ')+esc(invPlain(i))+'</span>';
    }).join("") + '</div>';
}
function nodeCard(l){
  var proj=scnProj(), b=locBadgeTxt(l);
  var hasMap = !!(l.map && l.map.imgId);
  var mapBar = '<div class="loc-map-bar">' +
    '<span class="dim">' + (hasMap ? ('🗺 已挂互动地图 · ' + ((l.map.pins || []).length) + ' 个标记' + ((l.map.fog && l.map.fog.enabled) ? ' · 迷雾已开' : '')) : '🗺 还没有挂此地点的大地图 / 场景平面图') + '</span>' +
    '<div class="spacer"></div>' +
    '<button class="sm' + (hasMap ? '' : ' ghost') + '" onclick="app.openLocMap(\'' + l.id + '\')">' + (hasMap ? '🗺 打开/编辑地图 ▸' : '🗺 导入此地点地图 ▸') + '</button>' +
  '</div>';
  return '<div class="list-item locnode loc-open" id="locrow_'+l.id+'" data-id="'+l.id+'">'+
    locHead(l, locChildren(l.id).length, true)+
    '<div class="metabar">'+(b.meta?'<span class="dim">'+b.meta+'</span>':'<span class="dim">还没有图片 / 索引 / 台词</span>')+'</div>'+
    visScopeHtml("loc", l)+
    mapBar +
    '<textarea class="loc-pub" data-id="'+l.id+'" data-field="desc" placeholder="公开描述（玩家可见）" style="margin-top:6px">'+esc(l.desc||"")+'</textarea>'+
    '<textarea class="loc-sec" data-id="'+l.id+'" data-field="secret" placeholder="🔒 仅 KP 机密（展示时隐藏）" style="margin-top:6px">'+esc(l.secret||"")+'</textarea>'+
    imgBlock("loc", l.id, l.imgs, true) +
    refChips(l.id, l.refs, proj, "loc", "scn") +
    refPicker(l.id, proj, "loc") +
    linesHtml(l.id, l.lines, "loc")+
  '</div>';
}
app.locEnter = function(id){ LOCFocus = id || null; renderLocations(); };
function renderClues(){
  var host=$("clueList"); if(!host) return; var sc=state.scenario;
  var proj=scnProj();
  host.innerHTML = sc.clues.length? sc.clues.map(function(c){
    var open=!!c.open, meta=[];
    if((c.imgs||[]).length) meta.push(c.imgs.length+" 图");
    if((c.refs||[]).length) meta.push(c.refs.length+" 索引");
    if((c.lines||[]).length) meta.push(c.lines.length+" 话语");
    var badges = (meta.length?'<span class="dim">'+meta.join(' · ')+'</span>':'')+
      (!open && c.text ? '<span class="dim ellip" title="'+esc(String(c.text))+'">'+esc(String(c.text).slice(0,24))+(c.text.length>24?"…":"")+'</span>' : '');
    var row = '<div class="list-item'+(c.revealed?' reveal-on':'')+'" id="cluerow_'+c.id+'"><div class="head">'+
      '<input type="checkbox" '+(c.revealed?'checked':'')+' data-act="reveal" data-id="'+c.id+'" style="flex:none" title="公开给玩家">'+
      '<span class="chev clue-toggle" data-act="open" data-id="'+c.id+'" title="展开/收起">'+(open?'▾':'▸')+'</span>'+
      '<input class="row-name" value="'+esc(c.title||"")+'" data-id="'+c.id+'" data-field="title" placeholder="线索标题（点这里改名）" data-nametip="线索标题">'+
      (open?'':badges)+
      '<div class="spacer"></div>'+
      '<button class="sm danger" data-act="del" data-id="'+c.id+'">×</button></div>';
    if(open){
      row += '<div class="metabar">'+badges+'</div>'+
        visScopeHtml("clue", c)+
        '<textarea class="clue-text" data-id="'+c.id+'" data-field="text" placeholder="线索内容" style="margin-top:6px">'+esc(c.text||"")+'</textarea>'+
        imgBlock("clue", c.id, c.imgs, true) +
        refChips(c.id, c.refs, proj, "clue", "scn") +
        refPicker(c.id, proj, "clue") +
        linesHtml(c.id, c.lines, "clue");
    }
    return row+'</div>';
  }).join(""):'<div class="empty">无线索</div>';
  host.querySelectorAll("[data-field]").forEach(function(el){ el.onchange=function(){ var cid=el.getAttribute("data-id"), k=el.getAttribute("data-field"); app.updClue(cid, k, el.value); if(k==="title"){ renderNlComposer(); refreshRefLabels("c", cid, el.value); } }; });
  host.querySelectorAll("[data-act]").forEach(function(el){ el.onclick=function(){ var id=el.getAttribute("data-id"); var a=el.getAttribute("data-act"); if(a==="reveal") app.toggleClue(id); else if(a==="open") app.toggleClueOpen(id); else app.delClue(id); }; });
  bindRefControls(host, renderClues, function(){ flushFields(host, function(id,k,v){ app.updClue(id,k,v); }); });
  bindLines(host);
  bindImgs(host);
}
app.toggleClueOpen = function(id){ var c=findIn(state.scenario.clues,id); if(c){ c.open=!c.open; save(); renderClues(); if(c.open){ var el=$("cluerow_"+id); if(el) el.scrollIntoView({behavior:"smooth",block:"nearest"}); } } };
app.toggleAllClues = function(){ var list=state.scenario.clues||[]; if(!list.length) return; var open=list.some(function(c){ return !c.open; }); list.forEach(function(c){ c.open=open; }); save(); renderClues(); flashChip(open?"已展开全部线索":"已收起全部线索"); };
app.addLocation=function(pid){ var sc=state.scenario; sc.locations=sc.locations||[]; var l={id:uid(),parent:pid||null,refs:[],name:"新地点",desc:"",secret:"",revealed:false,lines:[]}; sc.locations.push(l); save(); renderLocations(); focusRowName("locrow_"+l.id); };
app.updLoc=function(id,k,v){ var l=findIn(state.scenario.locations,id); if(l){ l[k]=v; save(); } };
app.revealLoc=function(id){ var l=findIn(state.scenario.locations,id); if(!l) return;
  if (!l.revealed) {
    revealLocCore(id);
    kpPromptCascadeForRevealed([{ t: "l", id: id, ctxLocId: id }], { sourceLabel: "地点：" + (l.name || "无名地点"), ctxLocId: id });
  } else {
    l.revealed = false;
    logShow("把地点「"+esc(l.name||"（无名）")+"」收回为机密");
    save(); renderLocations(); renderPool(); publishNow();
  }
};
app.delLocation=function(id){ var l=findIn(state.scenario.locations,id)||{};
  ui.ask("删除地点「"+(l.name||"（无名）")+"」？", { title:"删除地点", icon:"🗑", ok:"删除", danger:true,
    tip:"它的子地点会一并删除，挂在上面的图片与备团台词也一起清掉。" }).then(function(yes){
    if(!yes) return; var sc=state.scenario; var drop={}; (function mark(i){ drop[i]=1; sc.locations.filter(function(x){return x.parent===i;}).forEach(function(c){ mark(c.id); }); })(id); sc.locations.filter(function(x){return drop[x.id];}).forEach(function(x){ imgDropList(x.imgs); if(x.map && x.map.imgId) imgDrop(x.map.imgId); }); if(sc.activeMapLocId && drop[sc.activeMapLocId]) sc.activeMapLocId=null; sc.locations=sc.locations.filter(function(x){return !drop[x.id];}); save(); renderLocations(); renderMapView(); publishNow();
  }); };
app.openLocDisplay=function(){
  var sc=state.scenario; var locs=(sc.locations||[]); var ids={}; locs.forEach(function(l){ ids[l.id]=1; });
  var kids={}; locs.forEach(function(l){ var p=(l.parent&&ids[l.parent])?l.parent:"__root"; (kids[p]=kids[p]||[]).push(l); });
  function walk(key,depth){ var html=""; (kids[key]||[]).forEach(function(l){ if(!l.revealed) return; html+='<div class="disp-node" style="margin-left:'+(depth*16)+'px"><div class="disp-name">'+esc(l.name)+'</div>'+(l.desc?'<div class="disp-desc">'+esc(l.desc)+'</div>':'')+imgBlock("loc", l.id, l.imgs, false)+'</div>'; html+=walk(l.id,depth+1); }); return html; }
  var body=walk("__root",0)||'<div class="empty">还没有“已公开”的地点可展示；未公开节点与“仅 KP 机密”内容都不会显示。</div>';
  $("locDispBody").innerHTML=body;
  $("locDispTitle").textContent = state.scenario.title ? ("《"+state.scenario.title+"》· 地点") : "地点展示";
  $("locDispModal").style.display="flex";
  bindImgs($("locDispBody"));
};
app.closeLocDisplay=function(){ $("locDispModal").style.display="none"; };
app.addClue=function(){ var c={id:uid(),refs:[],title:"新线索",text:"",revealed:false,lines:[],open:true}; state.scenario.clues.push(c); save(); renderClues(); focusRowName("cluerow_"+c.id); };
app.updClue=function(id,k,v){ var c=findIn(state.scenario.clues,id); if(c){ c[k]=v; save(); } };
app.toggleClue=function(id){ var c=findIn(state.scenario.clues,id); if(!c) return;
  if (!c.revealed) {
    revealClueCore(id);
    kpPromptCascadeForRevealed([{ t: "c", id: id }], { sourceLabel: "线索：" + (c.title || "无名线索") });
  } else {
    c.revealed = false;
    logShow("收回了线索《"+esc(c.title||"（无名）")+"》");
    save(); renderClues(); renderPool(); publishNow();
  }
};
app.delClue=function(id){ var c=findIn(state.scenario.clues,id)||{};
  ui.ask("删除线索《"+(c.title||"（无名）")+"》？", { title:"删除线索", icon:"🗑", ok:"删除", danger:true,
    tip:"正文、图片和挂着的索引一起删除；已公开给玩家的记录不会被追回。" }).then(function(yes){
    if(!yes) return; imgDropList(c.imgs); state.scenario.clues=state.scenario.clues.filter(function(x){return x.id!==id;}); save(); renderClues();
  }); };
app.updNpc=function(id,k,v){ var n=findIn(state.scenario.npcs,id); if(n){ n[k]=v; save(); } };
app.updNpcCt=function(id,k,v){ var n=findIn(state.scenario.npcs,id); if(!n) return; n.ct=n.ct||{};
  if(k==="mobCount"){ n.ct.mobCount = String(v).trim()==="" ? null : Math.max(1, parseInt(v,10)||1); }
  else if(k==="dmg"){ n.ct.dmg = String(v||"").trim() || "1d6"; }
  else { n.ct[k] = Math.max(0, parseInt(v,10)||0); }
  save(); };
app.setNpcMob=function(id){ var n=findIn(state.scenario.npcs,id); if(!n) return; n.ct=n.ct||{}; n.ct.mob=!n.ct.mob; save(); renderNpcs(); };
app.delNpc=function(id){ var n=findIn(state.scenario.npcs,id)||{};
  ui.ask("删除 NPC「"+npcPlain(n)+"」？", { title:"删除 NPC", icon:"🗑", ok:"删除", danger:true,
    tip:"检定表、隐藏信息、地点分配与备团台词一起消失。" }).then(function(yes){
    if(!yes) return; imgDropList(n.imgs); state.scenario.npcs=state.scenario.npcs.filter(function(x){return x.id!==id;}); save(); renderNpcs();
  }); };
function findIn(arr,id){ return arr.filter(function(x){return x.id===id;})[0]; }

/* ============================================================
   IMPORT / EXPORT / SLOTS
   ============================================================ */
function exportPayload(){ var slots=[]; try{ slots=JSON.parse(localStorage.getItem(slotKey(CUR.slug))||"[]"); }catch(e){} return {__type:"coc-campaign-full",__ver:3,exportedAt:(new Date()).toISOString(),state:state,slots:slots,mode:MODE,imgs:imgExportMap()}; }
app.exportAll = function(){ download("coc-campaign-"+stamp()+".json", JSON.stringify(exportPayload(),null,2)); };

/* ---- single investigator card export/import (offline handoff PL->KP) ---- */
app.exportCard = function(id){ var inv=findInv(id); if(!inv){ flashChip("无此调查员",true); return; }
  download("coc-card-"+(inv.name||"investigator")+"-"+stamp()+".json", JSON.stringify({__type:"coc-card", card:inv},null,2)); };
function normalizeCard(c){ var inv=newInvestigatorTemplate(c&&c.name||"角色卡"); if(!c) return inv;
  inv.concept=c.concept||""; inv.occupation=c.occupation||""; inv.age=c.age||30;
  if(c.attributes) ["str","con","siz","dex","app","int","pow","edu","luck"].forEach(function(k){ if(c.attributes[k]!=null) inv.attributes[k]=clamp(parseInt(c.attributes[k],10)||0,0,999); });
  if(c.skills) Object.keys(c.skills).forEach(function(k){ inv.skills[k]=clamp(parseInt(c.skills[k],10)||0,0,999); });
  if(c.mov!=null) inv.mov=clamp(parseInt(c.mov,10)||inv.mov,1,99);
  if(c.items!=null) inv.items=c.items; if(c.phobias!=null) inv.phobias=c.phobias;
  if(c.status) inv.status=Object.assign({tempInsane:false,indInsane:false,seriousWound:false,dead:false,notes:""},c.status);
  inv._san=(c.san&&c.san.cur!=null)?c.san.cur:null; inv._hp=(c.hp&&c.hp.cur!=null)?c.hp.cur:null;
  inv._mp=(c.mp&&c.mp.cur!=null)?c.mp.cur:null; inv._luck=(c.luck&&c.luck.cur!=null)?c.luck.cur:null;
  if(!(c.attributes&&c.attributes.luck!=null) && inv._luck!=null) inv.attributes.luck=clamp(+inv._luck,0,99);
  return inv; }
app.importCard = function(ev){ var f=ev.target.files&&ev.target.files[0]; if(!f) return;
  if (MODE === "kp") { ui.tell("角色卡的导入/导出都在玩家端：KP 端只接收 PL「提交本团上阵」的卡。"); ev.target.value=""; return; }
  var rd=new FileReader();
  rd.onload=function(){ try{ var o=JSON.parse(rd.result); var cards=[];
    if(o && o.__type==="coc-card" && o.card) cards=[o.card];
    else if(Array.isArray(o)) cards=o;
    else if(o && Array.isArray(o.investigators)) cards=o.investigators;
    else if(o && o.attributes && o.skills) cards=[o];
    if(!cards.length){ ui.tell("未识别到角色卡数据"); ev.target.value=""; return; }
    if (myInv()) { ui.tell("本团已经有一张调查员：" + invPlain(myInv()) + "。\n一个玩家在一个团本里只跑一张卡，先删掉它再导入。"); ev.target.value=""; return; }
    if (cards.length > 1) logShow("文件里有 " + cards.length + " 张卡，一个团本只收第一张：" + esc(cards[0].name || "未命名"));
    var inv=normalizeCard(cards[0]); ensureCur(inv);
    if(inv._san!=null) inv.san.cur=clamp(inv._san,0,99); if(inv._hp!=null) inv.hp.cur=clamp(inv._hp,0,999);
    if(inv._mp!=null) inv.mp.cur=clamp(inv._mp,0,999); if(inv._luck!=null) inv.luck.cur=clamp(inv._luck,0,99);
    delete inv._san; delete inv._hp; delete inv._mp; delete inv._luck;
    inv.onstage = 0; inv.owner = NET.id;
    state.investigators.push(inv); state.myInvId = inv.id; state.active = inv.id;
    save(); renderAll(); flashChip("已导入角色卡 "+inv.name+"（点卡上的「📤 提交本团上阵」交给 KP）"); logShow("导入外部角色卡 "+esc(inv.name));
  }catch(e){ ui.tell("解析失败："+e.message); } };
  rd.readAsText(f); ev.target.value="";
};

/* ---- KP / PL / OB 身份：由本包定死（PKG），打开即进入，不再选择也不能切换 ---- */
var MODE = PKG;
/* 观察者端唯一的写动作是场外聊天，其余"能动手"的入口全在这一层挡掉（界面上由 .ob-hide 收掉） */
function canAct(){ return MODE !== "ob"; }
function obBlock(){ ui.tell("观察者端只读：局面由守密人下发，这里只有右下角的场外聊天能发言"); }
function applyMode(){ document.body.className="mode-"+MODE;
  var walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT), textNode;
  while((textNode=walker.nextNode())) textNode.nodeValue=textNode.nodeValue.split("coc_kp_").join("coc_"+PKG+"_");
  $("modeChip").style.cursor="pointer";
  $("modeChip").textContent=(MODE==="kp"?"🕯 守密人 KP":(MODE==="ob"?"👁 观察者 OB":"🔦 玩家 PL"));
  var role=(MODE==="kp"?"守密人端":(MODE==="ob"?"观察者端":"玩家端"));
  $("modeSubtitle").textContent=PRODUCT+" · "+role;
  document.title=PRODUCT+" · "+role;
  var f=$("foot"); if(f) f.textContent=PRODUCT+" · "+role+" · "+VER+"（"+BUILD_DATE+"）· 数据只存本机 · 一切掷骰仅供桌面跑团娱乐";
  var jw=$("joinWho"); if(jw) jw.textContent=(MODE==="ob"?"观察者 OB":"玩家 PL");
  if(MODE==="ob"){ var nl=$("namePlLabel"); if(nl) nl.textContent="你的显示名（只用于房间在线名单和场外聊天署名：旁观不往跑团记录里写字）"; var np=$("netNamePl"); if(np) np.placeholder="如：路过的朋友（留空即「观察者」）"; }
  if(MODE!=="kp"){ var cur=document.querySelector(".tab.active"); if(cur && cur.classList.contains("kp-only")) switchTab("dice"); } }
app.switchRole = function(){
  save();
  if(NET.online) app.netDisconnect();
  if (window.cocDesktop && window.cocDesktop.switchRole) {
    window.cocDesktop.switchRole("").catch(function(e){ ui.tell("切换失败：" + e.message); });
  } else {
    location.href = "/";
  }
};
app.importAll = function(ev){
  var f=ev.target.files[0]; if(!f) return; var rd=new FileReader();
  rd.onload=function(){ try{ var o=JSON.parse(rd.result); var full=(o&&o.__type==="coc-campaign-full"); var st=full?o.state:o; if(st&&st.investigators){ bkAuto(JSON.stringify(state), true); state=st; if(!state.scenario)state.scenario={title:"",scenes:[],locations:[],clues:[],npcs:[]}; if(!state.log)state.log=[]; state.investigators.forEach(ensureCur); if(o.imgs) imgImportMap(o.imgs); save(); if(full && o.slots!=null){ try{ localStorage.setItem(slotKey(CUR.slug), JSON.stringify(o.slots)); renderSlots(); }catch(e){} } renderAll(); flashChip("导入成功"+((o.mode&&o.mode!==MODE)?"（存档来自"+(o.mode==="kp"?"KP":"PL")+"端，身份按本包不变）":"")); } else ui.tell("文件格式不对"); }catch(e){ ui.tell("解析失败："+e.message); } };
  rd.readAsText(f); ev.target.value="";
};

/* ================= EXCEL (COC 7e card) IMPORT ================= */
function xjIsNum(x){ return typeof x==="number" && isFinite(x); }
function xjReadNum(x){ if(xjIsNum(x)) return x; if(x!=null){ var s=String(x).trim(); if(/^-?\d+(\.\d+)?$/.test(s)) return +s; } return null; }
function xjTxt(x){ return x==null?"":String(x).replace(/\s/g,"").replace(/[①②③④]/g,""); }
function xjFindSheet(wb,sub){ var nm=wb.SheetNames.filter(function(x){return x.indexOf(sub)>=0;})[0]; return nm? wb.Sheets[nm]:null; }
function xjGrid(ws){ return ws? XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:null}) : []; }
function xjFindLabel(grid,needles,maxR){ maxR=maxR||grid.length; var R=Math.min(grid.length,maxR);
  for(var r=0;r<R;r++){ var row=grid[r]||[]; for(var c=0;c<row.length;c++){ var v=xjTxt(row[c]); if(!v) continue;
    for(var k=0;k<needles.length;k++){ var nd=xjTxt(needles[k]); if(nd && (v===nd||v.indexOf(nd)>=0)) return {r:r,c:c}; } } }
  return null; }
function xjNumsRight(grid,r,c,limit){ limit=limit||4; var out=[], row=grid[r]||[]; for(var d=1;d<=10&&out.length<limit;d++){ var n=xjReadNum(row[c+d]); if(n!=null) out.push(n); } return out; }
function xjFirstTextRight(grid,r,c,skip){ skip=skip||[]; var row=grid[r]||[];
  for(var d=1;d<=8;d++){ var x=row[c+d]; if(x==null) continue; var s=String(x).trim(); if(!s) continue;
    if(xjReadNum(s)!=null) continue; var t=xjTxt(s); var bad=false;
    for(var k=0;k<skip.length;k++){ if(t.indexOf(skip[k])>=0){ bad=true; break; } }
    if(!bad) return s;
  } return ""; }

function xjReadSkills(pc){
  var skills={}, blocks=[];
  var R=Math.min(pc.length,22);
  for(var r=0;r<R;r++){ var row=pc[r]||[];
    for(var c=0;c<row.length;c++){
      if(xjTxt(row[c])==="技能名称"){
        var vc=-1;
        for(var cc=c+1;cc<row.length;cc++){ if(xjTxt(row[cc]).indexOf("成功率")>=0){ vc=cc; break; } }
        if(vc>=0) blocks.push({h:r,nameCol:c,valCol:vc});
      }
    }
  }
  blocks.forEach(function(b){
    for(var rr=b.h+1; rr<Math.min(pc.length,b.h+46); rr++){
      var raw=(pc[rr]||[])[b.nameCol];
      var nm=(raw==null)?"":String(raw).trim();
      if(!nm || xjTxt(nm)==="技能名称" || nm.length>26) continue;
      var val=xjReadNum((pc[rr]||[])[b.valCol]);
      if(val==null){ for(var dd=-2;dd<=2;dd++){ var t=xjReadNum((pc[rr]||[])[b.valCol+dd]); if(t!=null){ val=t; break; } } }
      if(val==null) val=0;
      var clean=nm.replace(/[①②③④Ω]/g,"").trim();
      if(/[：:]$/.test(nm)){ var sub=String((pc[rr]||[])[b.nameCol+1]||"").trim(); clean=nm.replace(/[：:]$/,"").trim(); if(sub && !/^[①②③④0-9]+$/.test(sub)) clean+="："+sub; }
      if(!clean) continue;
      var v2=Math.round(val);
      if(skills[clean]==null || v2>skills[clean]) skills[clean]=v2;
    }
  });
  return skills;
}

function parseCocWorkbook(wb){
  var scGrid=xjGrid(xjFindSheet(wb,"简化卡"));
  var pcGrid=xjGrid(xjFindSheet(wb,"人物卡"));
  var ag=(scGrid && scGrid.length)?scGrid:pcGrid;

  var attrs={};
  [["str",["力量STR","STR","力量"]],
   ["con",["体质CON","CON","体质"]],
   ["siz",["体型SIZ","SIZ","体型"]],
   ["dex",["敏捷DEX","DEX","敏捷"]],
   ["app",["外貌APP","APP","外貌"]],
   ["int",["智力INT","INT","智力"]],
   ["pow",["意志POW","POW","意志"]],
   ["edu",["教育EDU","EDU","教育"]]].forEach(function(p){
      var cell=xjFindLabel(ag,p[1],12);
      var arr=cell?xjNumsRight(ag,cell.r,cell.c,1):[];
      attrs[p[0]]=(arr[0]!=null?arr[0]:0);
  });

  function derArr(needles){ var cell=xjFindLabel(ag,needles,12); return cell?xjNumsRight(ag,cell.r,cell.c,2):[]; }
  function rightAny(needles){ var cell=xjFindLabel(ag,needles,12); if(!cell) return ""; var row=ag[cell.r]||[]; var bad=["伤害加值","体格","DamageBonus","Build","LUCK","MOV","CON","APP","EDU","SIZ","DEX","INT","POW","STR","HP","SAN","MP","Armor","护甲"];
    for(var d=1;d<=4;d++){ var x=row[cell.c+d]; if(x==null||String(x).trim()==="") continue; var t=xjTxt(String(x)); var hit=false; for(var k=0;k<bad.length;k++){ if(t===bad[k]){ hit=true; break; } } if(!hit) return String(x).trim(); } return ""; }
  var hpA=derArr(["HP","体力HP","体力"]), sanA=derArr(["SAN","理智SAN","理智"]), mpA=derArr(["MP","魔法MP","魔法"]);
  var der={
    hp:hpA[0]||0, hpMax:hpA[1]||0,
    san:sanA[0]||0,
    mp:mpA[0]||0,
    luck:derArr(["LUCK","幸运LUCK","幸运","运气"])[0]||0,
    mov:derArr(["MOV","移动力MOV","移动力"])[0]||8,
    db:rightAny(["DB","伤害加值DamageBonus","伤害加值"])||"0",
    build:rightAny(["Build","体格Build","体格"])||"0",
    armor:derArr(["Armor","护甲Armor","护甲"])[0]||0
  };

  var skills=xjReadSkills(pcGrid);
  var nameCell=xjFindLabel(pcGrid,["姓名"],6);
  var name=nameCell?xjFirstTextRight(pcGrid,nameCell.r,nameCell.c,["玩家","时代","职业序号","故乡","国籍"]):"";
  var occCell=xjFindLabel(pcGrid,["职业"],7);
  var occupation=occCell?xjFirstTextRight(pcGrid,occCell.r,occCell.c,["职业序号","国籍","时代","年龄"]):"";

  return {name:name, concept:"", occupation:occupation, attributes:attrs, derived:der, skills:skills,
          sheets:{simple:!!scGrid.length, full:!!pcGrid.length}};
}

var PENDING=null;
app.importXlsx=function(ev){
  var f=ev.target.files&&ev.target.files[0]; if(!f) return;
  if (MODE === "kp") { ui.tell("Excel 建卡在玩家端：调查员由 PL 自己导入并「提交本团上阵」。"); ev.target.value=""; return; }
  if(typeof XLSX==="undefined"){ ui.tell("未找到解析库 xlsx.full.min.js，请把它和本 HTML 放在同一目录。"); ev.target.value=""; return; }
  var rd=new FileReader();
  rd.onload=function(){ try{
    var wb=XLSX.read(new Uint8Array(rd.result),{type:"array"});
    PENDING=parseCocWorkbook(wb);
    renderReview();
    /* 一个团本一张卡：已经有卡了就只剩“覆盖”，不给出第二张的入口 */
    var mine = myInv();
    $("reviewNewBtn").style.display = mine ? "none" : "inline-block";
    $("reviewOverwriteBtn").style.display = mine ? "inline-block" : "none";
    $("reviewHint").textContent = mine
      ? "本团这张卡是「" + invPlain(mine) + "」：一个玩家在一个团本里只跑一张，Excel 只能覆盖到它上面（要换人先删掉它）。"
      : "核对/修正后确认导入；空白卡解析为 0 属正常，可手动补填。";
    $("reviewModal").style.display="flex";
  }catch(e){ ui.tell("解析失败："+e.message); } };
  rd.readAsArrayBuffer(f); ev.target.value="";
};
function skillRowHtml(name,val){ return '<div class="skillrow"><input class="rv-sn" value="'+esc(name)+'"><input class="rv-sv" type="number" value="'+val+'"><button class="sm ghost" onclick="var p=this.parentNode;p.parentNode.removeChild(p)">删</button></div>'; }
function renderReview(){
  var d=PENDING, a=d.attributes, dv=d.derived;
  var attrs=[["str","力量"],["con","体质"],["siz","体型"],["dex","敏捷"],["app","外貌"],["int","智力"],["pow","意志"],["edu","教育"]];
  var derived=[["hp","体力HP"],["hpMax","HP上限"],["san","理智SAN"],["mp","魔法MP"],["luck","幸运"],["mov","移动力"],["db","DB"],["build","体格"],["armor","护甲"]];
  var skillRows=Object.keys(d.skills).map(function(s){ return skillRowHtml(s,d.skills[s]); }).join("");
  if(!skillRows) skillRows='<div class="dim" style="padding:8px">未从「人物卡」识别到技能；若用的是别的模板可手动添加。</div>';
  $("reviewBody").innerHTML=
    '<div class="row"><div style="flex:2"><label>姓名</label><input id="rv_name" value="'+esc(d.name)+'"></div>'+
    '<div><label>概念 Concept</label><input id="rv_concept" value="'+esc(d.concept)+'"></div>'+
    '<div><label>职业 Occupation</label><input id="rv_occ" value="'+esc(d.occupation)+'"></div></div>'+
    '<label style="margin-top:12px">核心属性</label>'+
    '<div class="rv-attrs">'+attrs.map(function(p){ return '<div><label>'+p[1]+' '+p[0].toUpperCase()+'</label><input type="number" id="rv_'+p[0]+'" value="'+a[p[0]]+'"></div>'; }).join("")+'</div>'+
    '<label>衍生 / 池值</label>'+
    '<div class="rv-derived">'+derived.map(function(p){ return '<div><label>'+p[1]+'</label><input id="rv_'+p[0]+'" value="'+(dv[p[0]]==null?0:dv[p[0]])+'"></div>'; }).join("")+'</div>'+
    '<label>技能（成功率）· 可增删改，共 '+Object.keys(d.skills).length+' 项</label>'+
    '<div class="rv-skills" id="rv_skills">'+skillRows+'</div>'+
    '<button class="sm ghost" style="margin-top:8px" onclick="app.rvAddSkill()">+ 添加技能行</button>';
}
app.rvAddSkill=function(){ var host=$("rv_skills"); var t=document.createElement("div"); t.innerHTML=skillRowHtml("",0); host.appendChild(t.firstChild); };
app.closeReview=function(){ $("reviewModal").style.display="none"; };
app.applyReview=function(mode){
  var d=PENDING; if(!d) return;
  var inv=newInvestigatorTemplate($("rv_name").value||"导入调查员");
  inv.concept=$("rv_concept").value; inv.occupation=$("rv_occ").value;
  ["str","con","siz","dex","app","int","pow","edu"].forEach(function(k){ inv.attributes[k]=clamp(parseInt($("rv_"+k).value,10)||0,0,999); });
  inv.skills={};
  var rows=document.querySelectorAll("#rv_skills .skillrow");
  for(var i=0;i<rows.length;i++){ var n=rows[i].querySelector(".rv-sn").value.trim(); var v=parseInt(rows[i].querySelector(".rv-sv").value,10)||0; if(n) inv.skills[n]=clamp(v,0,999); }
  ensureCur(inv);
  var san=parseInt($("rv_san").value,10)||0, hp=parseInt($("rv_hp").value,10)||0, mp=parseInt($("rv_mp").value,10)||0,
      luck=parseInt($("rv_luck").value,10)||0, mov=parseInt($("rv_mov").value,10)||0;
  if(san>0) inv.san.cur=clamp(san,0,99);
  if(hp>0) inv.hp.cur=clamp(hp,0,999);
  if(mp>0) inv.mp.cur=clamp(mp,0,999);
  if(luck>0){ inv.attributes.luck=clamp(luck,0,99); inv.luck.cur=clamp(luck,0,99); }
  if(mov>0) inv.mov=clamp(mov,1,99);
  inv.notes={db:$("rv_db").value, build:$("rv_build").value, armor:$("rv_armor").value};
  var mine = myInv();
  if (mode === "overwrite") {
    if (!mine) { ui.tell("本团还没有调查员可覆盖，点「导入为新调查员」即可。"); return; }
    var idx = -1; for (var j = 0; j < state.investigators.length; j++) { if (state.investigators[j].id === mine.id) { idx = j; break; } }
    /* 覆盖换的是卡面内容，不换这张卡在本团的身份、卡主与上阵状态 */
    inv.id = mine.id; inv.owner = mine.owner || NET.id; inv.onstage = mine.onstage;
    if (idx >= 0) state.investigators[idx] = inv; else state.investigators.push(inv);
    state.myInvId = inv.id;
    if (!state.active || state.active === mine.id) state.active = inv.id;
  } else {
    if (mine) { flashChip("本团已有卡：" + mine.name + "，先删掉才能再导入", true); return; }
    inv.owner = NET.id;
    state.investigators.push(inv); state.myInvId = inv.id; state.active = inv.id;
  }
  save(); renderAll(); publishNow(); app.closeReview();
  flashChip(mode==="overwrite"?"已覆盖本团这张卡："+inv.name:"已导入 "+inv.name);
  logShow("从 Excel 导入调查员 "+esc(inv.name)+"（"+Object.keys(inv.skills).length+" 项技能）");
};

app.exportLog = function(){
  ensureTags();
  var hasVt = state.log.some(function(l){ return typeof l.vt === "number"; });
  var txt = "COC 跑团记录  "+stamp()+"\n剧本："+(state.scenario.title||"未命名")+"　（本记录汇总 KP 与各 PL 的双向内容，不含场外聊天；【】里是发言人，只标在真正说出口的话上，骰点/燃运/进出场等系统提示不带；标【仅KP】的条目没有发给玩家"+(hasVt ? "；开团时开了团内时钟的条目，方括号里还带团内时刻和当时挂上的地点" : "")+"）\n\n"+
    state.log.slice().reverse().map(function(l){
      var who = l.priv ? "【仅KP】 " : (isSpeech(l) && l.byName ? ("【"+stripTags(l.byName)+"】 ") : "");
      var vt = vtLabel(l);
      return "["+l.t+"] "+(vt ? "【"+vt+"】 " : "")+who+stripTags(l.text);
    }).join("\n");
  download("coc-log-"+stamp()+".txt", txt);
};
app.clearLog = function(){ ui.ask("清空全部日志？", { title:"清空日志", icon:"🗑", ok:"清空", danger:true,
  tip:"本团本的跑团记录与骰池一次抹掉，导出文件不受影响，页面上找不回来。" }).then(function(yes){
  if(!yes) return; state.log=[]; lfReset(); save(); renderLogView(); renderLf(); renderPool(); }); };
function stripTags(s){ var div=document.createElement("div"); div.innerHTML=s; return div.textContent||""; }
function stamp(){ var t=new Date(); return t.getFullYear()+pad2(t.getMonth()+1)+pad2(t.getDate())+"-"+pad2(t.getHours())+pad2(t.getMinutes()); }
function download(name, content){
  var blob=new Blob([content],{type:"application/octet-stream"}); var a=document.createElement("a");
  a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },100);
}
app.saveSlot = function(){
  var name = $("saveName").value||"未命名";
  var slots = JSON.parse(localStorage.getItem(slotKey(CUR.slug))||"[]");
  slots.unshift({name:name, time:stamp(), data:JSON.parse(JSON.stringify(state))});
  if(slots.length>20) slots.length=20;
  localStorage.setItem(slotKey(CUR.slug), JSON.stringify(slots)); renderSlots(); flashChip("已存快照");
};
app.loadSlot = function(i){ var slots=JSON.parse(localStorage.getItem(slotKey(CUR.slug))||"[]"); if(!slots[i])return;
  ui.ask("载入快照「"+slots[i].name+"」？", { title:"载入快照", icon:"⤵", ok:"覆盖载入", danger:true,
    tip:"当前进度会被这份快照覆盖，快照之后做的改动会丢。" }).then(function(yes){
    if(!yes) return; bkAuto(JSON.stringify(state), true); state=slots[i].data; state.investigators.forEach(ensureCur); save(); renderAll();
  }); };
app.delSlot = function(i){ var slots=JSON.parse(localStorage.getItem(slotKey(CUR.slug))||"[]"); slots.splice(i,1); localStorage.setItem(slotKey(CUR.slug),JSON.stringify(slots)); renderSlots(); };
function renderSlots(){
  var slots=JSON.parse(localStorage.getItem(slotKey(CUR.slug))||"[]");
  $("slotList").innerHTML = slots.length? slots.map(function(s,i){
    return '<div class="list-item"><div class="head"><b>'+esc(s.name)+'</b><span class="dim">'+s.time+' · '+s.data.investigators.length+' 名调查员</span>'+
      '<div class="spacer"></div><button class="sm ghost" onclick="app.loadSlot('+i+')">载入</button>'+
      '<button class="sm danger" onclick="app.delSlot('+i+')">删</button></div></div>';
  }).join(""):'<div class="empty">暂无快照</div>';
}

/* ============ 本机自动备份 ============
   整团只有 campKey 那一份，清缓存、误点「清空本地存档」、换浏览器都能一次抹掉，
   所以每次落盘顺手留几份旧的。跑团中 save() 每点一下都跑，故三条闸：两份之间至少隔
   BK_EVERY、内容真变过才留、一个团本最多 BK_KEEP 份且不超 BK_BUDGET 个字符（超了从最旧的丢）。
   只存整团 JSON：图片走 LS_IMG 那一套，不进这里，也不下发、不导出。 */
var LS_BK = ls("bk_v1");
var BK_KEEP = 8, BK_EVERY = 3*60*1000, BK_BUDGET = 3000000;
function bkIdxKey(slug){ return LS_BK + "#idx#" + slug; }
function bkDataKey(slug,t){ return LS_BK + "#" + slug + "#" + t; }
function bkOn(){ try{ return localStorage.getItem(LS_BK+"#on") !== "0"; }catch(e){ return true; } }
function bkIdx(slug){ try{ var r=localStorage.getItem(bkIdxKey(slug)); var a=r?JSON.parse(r):null; return Array.isArray(a)?a:[]; }catch(e){ return []; } }
function bkIdxWrite(slug,a){ try{ localStorage.setItem(bkIdxKey(slug), JSON.stringify(a)); }catch(e){} }
function bkForget(slug,t){ try{ localStorage.removeItem(bkDataKey(slug,t)); }catch(e){} }
function bkPurge(slug){ var a=bkIdx(slug); a.forEach(function(x){ bkForget(slug,x.t); }); try{ localStorage.removeItem(bkIdxKey(slug)); }catch(e){} }
function bkHash(s){ var h=2166136261; for(var i=0;i<s.length;i++){ h ^= s.charCodeAt(i); h = (h*16777619)>>>0; } return h + "-" + s.length; }
function bkKB(n){ return Math.round((+n||0)/1024) + " KB"; }
/* 备份内容本身：丢了就 silently 不存这一份，绝不为它把主存档的写入挤掉 */
function bkSave(txt){
  var a = bkIdx(CUR.slug), h = bkHash(txt), t = Math.max(Date.now(), a.length ? a[0].t+1 : 1), saved = false;
  for(var guard=0; guard<8 && !saved; guard++){
    try{ localStorage.setItem(bkDataKey(CUR.slug, t), txt); saved = true; }
    catch(e){ if(a.length<=1) break; var old=a.pop(); bkForget(CUR.slug, old.t); }   /* 挤不掉最旧的就放弃这份备份 */
  }
  if(!saved) return false;
  a.unshift({t:t, hash:h, size:txt.length, logN:(state.log?state.log.length:0), invN:(state.investigators?state.investigators.length:0)});
  while(a.length>BK_KEEP){ bkForget(CUR.slug, a.pop().t); }
  var total=0; a.forEach(function(x){ total += (+x.size||0); });
  while(a.length>1 && total>BK_BUDGET){ var dr=a.pop(); total -= (+dr.size||0); bkForget(CUR.slug, dr.t); }
  bkIdxWrite(CUR.slug, a);
  return true;
}
function bkAuto(txt, force){
  if(!CUR || !txt || (!bkOn() && !force)) return false;
  try{
    var a = bkIdx(CUR.slug);
    if(!force && a.length && Date.now()-a[0].t < BK_EVERY) return false;
    if(!force && a.length && a[0].hash === bkHash(txt)) return false;   /* 这段时间根本没改过，不必多占一格 */
    return bkSave(txt);
  }catch(e){ return false; }
}
app.bkNow = function(){
  var ok = bkAuto(JSON.stringify(state), true);
  renderBk(); flashChip(ok ? "已存一份备份" : "备份没存下(本机空间不够?)", ok ? false : true);
};
app.bkToggle = function(on){ try{ localStorage.setItem(LS_BK+"#on", on?"1":"0"); }catch(e){} if(on) bkAuto(JSON.stringify(state), false); renderBk(); flashChip(on?"自动备份已打开":"自动备份已关掉（已有的备份还在，照常能回）"); };
app.bkDel = function(t){ var slug=CUR.slug;
  ui.ask("删掉 "+modWhen(t)+" 那一份备份？", { title:"自动备份", icon:"⚠", ok:"删除", danger:true,
    tip:"删掉就找不回来了。列表里最旧的那份被删不影响当前进度。" }).then(function(yes){
    if(!yes) return; bkForget(slug,t); bkIdxWrite(slug, bkIdx(slug).filter(function(x){ return x.t!==t; })); renderBk(); flashChip("已删掉一份备份");
  }); };
app.bkRestore = function(t){
  var slug = CUR.slug, data = "";
  try{ data = localStorage.getItem(bkDataKey(slug,t)) || ""; }catch(e){}
  if(!data){
    bkIdxWrite(slug, bkIdx(slug).filter(function(x){ return x.t!==t; })); renderBk();
    ui.tell("这一份的内容已经不在了（多半是被浏览器清过），列表里那条已经帮你去掉。", { title:"自动备份" }); return;
  }
  var parsed = null; try{ parsed = JSON.parse(data); }catch(e){}
  if(!parsed || !parsed.investigators){ ui.tell("这一份读不出来（存档坏了）。", { title:"自动备份" }); return; }
  ui.ask("回到 "+modWhen(t)+" 那一份？", { title:"自动备份", icon:"⤵", ok:"覆盖当前", danger:true,
    tip:"先把手上这份存成新备份，再被旧的那份覆盖，后悔了还能从列表里跳回来。图片不在备份里：旧版本引用的图要是之后被删过，回来是空位。" }).then(function(yes){
    if(!yes) return;
    bkAuto(JSON.stringify(state), true);
    state = parsed;
    if(!state.scenario) state.scenario={title:"",scenes:[],locations:[],clues:[],npcs:[]};
    if(!state.log) state.log=[];
    state.investigators.forEach(ensureCur);
    save(); renderAll(); flashChip("已回到 "+modWhen(t)+" 那一份");
  }); };
function renderBk(){
  var host=$("bkList"); if(!host) return;
  var sw=$("bkOnSw"); if(sw) sw.checked = bkOn();
  var a = bkIdx(CUR ? CUR.slug : "");
  var meta=$("bkMeta");
  if(meta) meta.textContent = a.length ? ("本团 "+a.length+" 份 · 共 "+bkKB(a.reduce(function(s,x){ return s+(+x.size||0); },0))) : (bkOn()?"还没存过":"自动备份已关");
  host.innerHTML = a.length ? a.map(function(x){
    return '<div class="list-item"><div class="head"><b>'+modWhen(x.t)+'</b>'+
      '<span class="dim">'+campAgo(x.t)+' · '+(+x.invN||0)+' 名调查员 · '+(+x.logN||0)+' 条记录 · '+bkKB(x.size)+'</span>'+
      '<div class="spacer"></div><button class="sm ghost" onclick="app.bkRestore('+x.t+')">回到这一版</button>'+
      '<button class="sm danger" onclick="app.bkDel('+x.t+')">删</button></div></div>';
  }).join("") : '<div class="empty">'+(bkOn()?"还没存过备份：改动攒够几分钟、或点一次「现在存一份」就有了。":"自动备份已关掉；点「现在存一份」仍然存得下。")+'</div>';
}

/* ============================================================
   本机存档清单 + 彻底清除
   存档躺在浏览器 localStorage 里，没有文件夹可翻；这些数据只要有一条还在，
   团本就一直挂在「团本库」里。所以先把每个团本占了哪几类键、多大列明白，
   再给一条真能清干净的路：整团 + 快照 + 自动备份 + 图片 + 索引那一行一起删，
   删之前不自动留任何东西（留了就等于没清）。不可逆，所以两道确认：先看清要删什么，
   再手打口令。
   ============================================================ */
function lsScan(prefix){ var n=0, bytes=0;
  try{ for(var i=0;i<localStorage.length;i++){ var k=localStorage.key(i); if(k && k.indexOf(prefix)===0){ n++; bytes += k.length + (localStorage.getItem(k)||"").length; } } }catch(e){}
  return {n:n, bytes:bytes}; }
function lsKeyBytes(key){ try{ var v=localStorage.getItem(key); return v ? key.length + v.length : 0; }catch(e){ return 0; } }
function campFootprint(slug){
  var img = lsScan(LS_IMG+"#"+slug+"#"), bk = lsScan(LS_BK+"#"+slug+"#");
  var slots=[]; try{ slots = JSON.parse(localStorage.getItem(slotKey(slug))||"[]"); }catch(e){}
  if(!Array.isArray(slots)) slots=[];
  var f = { state:lsKeyBytes(campKey(slug)), slotN:slots.length, slotBytes:lsKeyBytes(slotKey(slug)),
            bkN:bk.n, bkBytes:bk.bytes + lsKeyBytes(bkIdxKey(slug)), imgN:img.n, imgBytes:img.bytes };
  f.bytes = f.state + f.slotBytes + f.bkBytes + f.imgBytes;
  return f;
}
function renderLs(){
  var host=$("lsList"); if(!host || !CAMPAIGNS) return;
  var order = CAMPAIGNS.map(function(c,i){ return {c:c, i:i}; }).sort(function(a,b){ return (b.c.updated||0)-(a.c.updated||0); });
  var total=0;
  host.innerHTML = order.map(function(o){
    var f = campFootprint(o.c.slug); total += f.bytes;
    return '<div class="list-item"><div class="head"><b>'+esc(o.c.name)+'</b>'+
      (CUR && CUR.slug===o.c.slug ? '<span class="tg on">当前</span>' : '')+
      '<span class="dim">'+campAgo(o.c.updated)+' · 共 '+bkKB(f.bytes)+'（整团 '+bkKB(f.state)+' · 快照 '+f.slotN+' · 备份 '+f.bkN+' · 图片 '+f.imgN+'）</span>'+
      '<div class="spacer"></div><button class="sm danger" onclick="app.wipeCampaign('+o.i+')">清除这个团</button></div></div>';
  }).join("");
  var t=$("lsTotal"); if(t) t.textContent = "本机 "+CAMPAIGNS.length+" 个团本 · 共 "+bkKB(total);
}
function purgeCampaignData(slug){
  try{ localStorage.removeItem(campKey(slug)); localStorage.removeItem(slotKey(slug)); }catch(e){}
  bkPurge(slug); imgPurgeCampaign(slug);
}
/* 删完还得让页面有个"当前团本"：列表空了就现建一个空的默认团本 */
function afterCampaignPurged(wasCur){
  if(!CAMPAIGNS.length){ CAMPAIGNS.push(ensureNet({slug:uniqueSlug("默认团本"), name:"默认团本", updated:Date.now()})); }
  writeCampaignIndex(); setCur(CAMPAIGNS[0].slug);
  state = ensureCampaignState(CUR.slug); state.investigators.forEach(ensureCur);
  renderAll(); syncNetInputs(); renderCampaignUI(); if(wasCur) followRoom();
}
function footprintTip(c, f){
  return "整团存档 "+bkKB(f.state)+"、快照 "+f.slotN+" 份、自动备份 "+f.bkN+" 份、图片 "+f.imgN+" 张会一起删掉，这个团本随后从「团本库」里消失。"+
    "清除前不会自动留任何东西——删了找不回来，要带走先点「导出当前团本」。";
}
app.wipeCampaign = function(i){
  var c = (CAMPAIGNS||[])[i]; if(!c) return;
  var f = campFootprint(c.slug);
  ui.ask("彻底清除【"+c.name+"】在本机的全部存档？", { title:"清除团本存档", icon:"⚠", ok:"下一步", danger:true,
    tip:footprintTip(c, f)+" PL 的本机笔记、「我的标注」与聊天名是另一套数据，不在这里。" }).then(function(yes){
    if(!yes) return;
    ui.input("最后确认：输入 清除 才会删", { title:"清除团本存档", icon:"⚠", ok:"清除", placeholder:"清除",
      tip:"要删的是【"+c.name+"】，"+bkKB(f.bytes)+"。打错字或点取消都作罢。" }).then(function(v){
      if(v==null) return;
      if(String(v).trim() !== "清除"){ ui.tell("口令不对，没有清除任何东西。", { title:"清除团本存档" }); return; }
      var wasCur = !!(CUR && CUR.slug===c.slug);
      purgeCampaignData(c.slug);
      CAMPAIGNS = CAMPAIGNS.filter(function(x){ return x.slug!==c.slug; });
      afterCampaignPurged(wasCur);
      flashChip("已彻底清除："+c.name);
    });
  });
};
app.wipeAllCampaigns = function(){
  var list = (CAMPAIGNS||[]).slice(); if(!list.length) return;
  var total=0; list.forEach(function(c){ total += campFootprint(c.slug).bytes; });
  ui.ask("清除本机全部 "+list.length+" 个团本的存档（共 "+bkKB(total)+"）？", { title:"清除全部存档", icon:"⚠", ok:"下一步", danger:true,
    tip:"包括："+list.map(function(c){ return c.name; }).join("、")+"。整团存档、快照、自动备份、图片和团本库里的条目一起清干净，"+
      "清完页面回到一个空的默认团本。删之前不留任何东西，找不回来——要带走先逐个导出。PL 的本机笔记和聊天名不在这里。" }).then(function(yes){
    if(!yes) return;
    ui.input("最后确认：输入 清除全部 才会删", { title:"清除全部存档", icon:"⚠", ok:"清除全部", placeholder:"清除全部",
      tip:"要清 "+list.length+" 个团本、共 "+bkKB(total)+"，这一步做完本机就没有团本存档了。" }).then(function(v){
      if(v==null) return;
      if(String(v).trim() !== "清除全部"){ ui.tell("口令不对，没有清除任何东西。", { title:"清除全部存档" }); return; }
      list.forEach(function(c){ purgeCampaignData(c.slug); });
      try{ localStorage.removeItem(LS_CAMP); localStorage.removeItem(LS_CAMP+"#cur"); localStorage.removeItem(LS_KEY); }catch(e){}
      CAMPAIGNS = [];
      afterCampaignPurged(true);
      flashChip("已清除本机 "+list.length+" 个团本的存档");
    });
  });
};

/* ============================================================
   RENDER ALL + INIT
   ============================================================ */

/* ============ CAMPAIGN (团本库) ============ */
app.openCampaign=function(){ renderCampaignUI(); $("campaignModal").style.display="flex"; };
app.closeCampaign=function(){ $("campaignModal").style.display="none"; };
app.switchCampaign=function(slug){ if(!findCampBySlug(slug)) return; if(CUR&&slug===CUR.slug) return; save(); setCur(slug); state=ensureCampaignState(slug); state.investigators.forEach(ensureCur); save(); lfReset(); renderAll(); syncNetInputs(); flashChip("已切换到团本："+CUR.name);
  /* 后一次 save 是必须的：切进来也算"碰过"，列表那行才会把它顶到最前 */
  /* 团本 ↔ 房间一一绑定：联机跟着挪到这一本自己的房间，绝不把新团的内容推进旧房间 */
  followRoom(); };
app.newCampaign=function(){ ui.input("新团本名称（联机时也用它当房间名）", { title:"新建团本", icon:"📖", ok:"创建", placeholder:"例如 血手稿" }).then(function(name){
  if(name==null) return; name=name.trim();
  if(!name){ ui.tell("名称不能为空。", { title:"新建团本" }); return; }
  if(findCampByName(name)){ ui.tell("已经有同名团本了，直接在“团本”里切过去就行。", { title:"新建团本" }); return; }
  var slug=uniqueSlug(name); var c=ensureNet({slug:slug,name:name,updated:Date.now()}); CAMPAIGNS.push(c); writeCampaignIndex(); var st=defaultState(); seedDemoCampaign(st,name); try{ localStorage.setItem(campKey(slug),JSON.stringify(st)); }catch(e){} setCur(slug); state=st; renderAll(); syncNetInputs(); followRoom(); renderCampaignUI(); flashChip("已新建团本："+name);
}); };
app.renameCampaign=function(){ if(!CUR) return; ui.input("重命名当前团本", { title:"重命名团本", icon:"✎", ok:"改名", value:CUR.name }).then(function(name){
  if(name==null) return; name=name.trim();
  if(!name){ ui.tell("名称不能为空。", { title:"重命名团本" }); return; }
  if(findCampByName(name)&&name!==CUR.name){ ui.tell("已经有别的团本叫这个名字了。", { title:"重命名团本" }); return; }
  var oldName=CUR.name, oldRoom=roomOf(CUR);
  CUR.name=name; if(!state.scenario) state.scenario={title:"",scenes:[],locations:[],clues:[],npcs:[]}; state.scenario.title=name; writeCampaignIndex();
  /* 团本 ↔ 房间一一绑定：房间名一直是跟着团本名的，改名就跟着改；KP 单独改过的房间名保留不动 */
  if(MODE==="kp" && oldRoom===oldName){ ensureNet(CUR); CUR.net.room=name; writeCampaignIndex(); if(NET.online && NET.room===oldName) app.netRepoint(name); }
  save(); renderAll(); syncNetInputs(); renderCampaignUI(); flashChip("已重命名为："+name);
}); };
app.delCampaign=function(){ if(!CUR) return; if(CAMPAIGNS.length<=1){ ui.tell("至少保留一个团本。", { title:"删除团本" }); return; }
  ui.ask("删除团本「"+CUR.name+"」？", { title:"删除团本", icon:"⚠", ok:"删除", danger:true,
    tip:"这个团本的本地存档、快照、自动备份和图片一起不可恢复——自动备份也一并清掉，想带走请先点“导出整团存档”。" }).then(function(yes){
    if(!yes) return; var slug=CUR.slug; try{ localStorage.removeItem(campKey(slug)); localStorage.removeItem(slotKey(slug)); }catch(e){} bkPurge(slug); imgPurgeCampaign(slug); CAMPAIGNS=CAMPAIGNS.filter(function(c){return c.slug!==slug;}); writeCampaignIndex(); setCur(CAMPAIGNS[0].slug); state=ensureCampaignState(CUR.slug); state.investigators.forEach(ensureCur); save(); renderAll(); syncNetInputs(); followRoom(); renderCampaignUI(); flashChip("已删除，切到："+CUR.name);
  }); };
app.saveCampaignPw=function(){ if(!CUR) return; var v=$("campPw")?$("campPw").value:""; ensureNet(CUR); CUR.net.password=(v||"").trim(); writeCampaignIndex(); syncNetInputs(); renderCampaignUI(); flashChip("已保存团本密码"); };
function renderCampaignUI(){
  var chip=$("campChip"); if(chip && CUR) chip.textContent="团本："+CUR.name;
  var host=$("campList");
  if(host && CAMPAIGNS){
    var list=CAMPAIGNS.slice().sort(function(a,b){ return (b.updated||0)-(a.updated||0); });
    host.innerHTML=list.map(function(c){
      var isCur=!!(CUR&&CUR.slug===c.slug), net=c.net||{}, tg=[];
      if(isCur) tg.push('<span class="tg on">当前</span>');
      if(MODE==="kp"){
        if(net.openedAt) tg.push('<span class="tg on">已建过房</span>');
        if(net.password) tg.push('<span class="tg">🔒 有密码</span>');
      } else if(net.joinedAt) tg.push('<span class="tg on">参加过</span>');
      if(net.room && net.room!==c.name) tg.push('<span class="tg">房间：'+esc(net.room)+'</span>');
      var meta=campAgo(c.updated)+(c.logN==null?"":" · "+c.logN+" 条记录");
      return '<div class="campRow'+(isCur?" cur":"")+'" data-camp="'+esc(c.slug)+'"><span class="nm">'+esc(c.name)+'</span><span class="mt">'+esc(meta)+'</span>'+tg.join("")+'</div>';
    }).join("") || '<div class="dim">还没有团本，点下面「+ 新建团本」。</div>';
    host.querySelectorAll("[data-camp]").forEach(function(el){ el.onclick=function(){ app.closeCampaign(); app.switchCampaign(el.getAttribute("data-camp")); if(MODE==="pl") switchTab("explore"); }; });
  }
  var pw=$("campPw"); if(pw && CUR) pw.value=(CUR.net&&CUR.net.password)?CUR.net.password:"";
}

/* ===== NPC APPEARANCES + PL EXPLORE ===== */
var NPCHF = "all";
var ENC_KEY = ls("enc_v1");   /* PL-local: NPC encounters + notes per investigator. PL build swaps prefix to coc_pl_ (isolated). Never in state, never synced, never exported. */
var LS_EXP_OPEN = ls("expopen_v1");  /* 本机视图状态：「地点 · 见闻」里哪几条 NPC 摊开了。纯界面偏好，不进存档、不上行 */
var EXPOPEN = {}; try { EXPOPEN = JSON.parse(localStorage.getItem(LS_EXP_OPEN) || "{}") || {}; } catch (e) { EXPOPEN = {}; }
function expOpenSet(key, on) {
  if (on) EXPOPEN[key] = true; else EXPOPEN[key] = !EXPOPEN[key];
  try { localStorage.setItem(LS_EXP_OPEN, JSON.stringify(EXPOPEN)); } catch (e) {}
}
function expOpenToggle(key, elId) {
  expOpenSet(key);
  renderExplore();
  if (EXPOPEN[key]) { var el = $(elId); if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" }); }
}

/* pure public projection of the scenario = what PL is allowed to see. no side effects. */
function publicProject() {
  var sc = state.scenario || {};
  var revLoc = {};
  var locations = (sc.locations || []).filter(function (l) { return l.revealed; });
  locations.forEach(function (l) { revLoc[l.id] = 1; });
  var locs = locations.map(function (l) { return { id: l.id, parent: l.parent, name: l.name, desc: l.desc, revealed: true, refs: l.refs || [], imgs: l.imgs || [] }; });
  var clues = (sc.clues || []).filter(function (c) { return c.revealed; })
    .map(function (c) { return { id: c.id, title: c.title, text: c.text, revealed: true, refs: c.refs || [], imgs: c.imgs || [] }; });
  var npcs = (sc.npcs || []).map(function (n) {
    var ap = (n.appear || []).filter(function (a) { return a.visible && revLoc[a.loc]; }).map(function (a) { return { loc: a.loc, visible: true }; });
    return { id: n.id, name: n.name, role: n.role, hrole: n.hpub ? String(n.hrole || "") : "", hpub: !!n.hpub, stats: "", checks: [], appear: ap, refs: n.refs || [], imgs: n.imgs || [] };
  }).filter(function (n) { return n.appear.length > 0; });
  return { title: sc.title || "", locations: locs, clues: clues, npcs: npcs };
}

/* ---- NPC roster editor (KP side): location filter + multi-location appearances + per-place visibility ---- */
function renderNpcs() {
  var host = $("npcList"); if (!host) return; var sc = state.scenario; sc.npcs = sc.npcs || []; sc.locations = sc.locations || [];
  /* 检定页那两个下拉跟着名册走：NPC 改名 / 增删 / 公开状态或预填检定一变就刷新 */
  fillNpcCheckSelect(); fillSkillSelect();
  var proj = scnProj();
  var bar = $("npcFilterBar");
  /* 地点候选统一：已公开的排前面，没公开的标注“·未公开” */
  var locPick = function () { var a = pickProj(null).l.slice(); a.sort(function (x, y) { return (y.pub ? 1 : 0) - (x.pub ? 1 : 0); }); return a; };
  if (bar) {
    var opts = '<option value="all">全部地点</option>' + locPick().map(function (l) {
      return '<option value="' + l.id + '"' + (NPCHF === l.id ? ' selected' : '') + '>' + esc(l.name) + (l.pub ? "" : " ·未公开") + '</option>';
    }).join("");
    bar.innerHTML = '<span class="dim" style="flex:none;margin-right:6px">按地点筛选</span><select id="npcLocFilter" style="flex:1">' + opts + '</select>';
    var s = $("npcLocFilter"); if (s) s.onchange = function () { NPCHF = this.value; renderNpcs(); };
  }
  var list = (NPCHF && NPCHF !== "all") ? sc.npcs.filter(function (n) { return (n.appear || []).some(function (a) { return a.loc === NPCHF; }); }) : sc.npcs;
  if (!list.length) { host.innerHTML = '<div class="empty">' + (NPCHF !== "all" ? "该地点暂无 NPC" : "无 NPC") + '</div>'; return; }
  var revLoc = {};
  sc.locations.forEach(function (l) { if (l.revealed) revLoc[l.id] = 1; });
  var addOpts = sc.locations.length ? locPick().map(function (l) { return '<option value="' + l.id + '">' + esc(l.name) + (l.pub ? "" : " ·未公开") + '</option>'; }).join("") : '<option value="">(先添加地点)</option>';
  host.innerHTML = list.map(function (n) {
    var ap = n.appear || [];
    var apMap = {}; ap.forEach(function (a) { apMap[a.loc] = a; });
    /* 玩家“看得到他”要同时满足：这个地点对他可见 + 这个地点本身已公开 */
    var pubN = 0, waitN = 0;
    ap.forEach(function (a) { if (!a.visible) return; if (revLoc[a.loc]) pubN++; else waitN++; });
    var open = !!n.open;
    var meta = [];
    if (ap.length) meta.push(ap.length + " 地点");
    if ((n.imgs || []).length) meta.push(n.imgs.length + " 图");
    if ((n.refs || []).length) meta.push(n.refs.length + " 索引");
    if ((n.lines || []).length) meta.push(n.lines.length + " 话语");
    if (n.secret) meta.push("🔒");
    var pubs = pubN ? '<span class="dim" style="flex:none;color:var(--gold2)" title="玩家当前能在 ' + pubN + ' 个地点看到他">👁 可见 ' + pubN + ' 地</span>'
      : (waitN ? '<span class="dim" style="flex:none" title="NPC 已设为可见，但那些地点还没公开，玩家还看不到">🔒 等地点公开 ' + waitN + '</span>'
               : '<span class="dim" style="flex:none" title="玩家看不到这条 NPC">🔒 未公开</span>');
    var lr = n.lastRoll ? '<span class="dim" style="flex:none;color:' + (n.lastRoll.ok ? "var(--gold2)" : "#e08a7c") + '">上次 ' + esc(n.lastRoll.label) + " " + n.lastRoll.roll + "/" + n.lastRoll.target + " " + esc(n.lastRoll.verdict) + (n.lastRoll.priv ? " · 🔒私" : "") + "</span>" : "";
    var htag = (function () {
      var s = String(n.hrole || "").trim(); if (!s) return '';
      var snip = s.length > 16 ? esc(s.slice(0, 16)) + "…" : esc(s);
      return n.hpub
        ? '<span class="dim" style="flex:none;color:var(--gold2)" title="隐藏身份已公开：玩家端凡出现他名字的地方都带「（' + esc(s) + '）」后缀">🔓 身份 ' + snip + '</span>'
        : '<span class="dim" style="flex:none" title="隐藏身份只有你看得见，未公开前不下发">🔒 身份 ' + snip + '</span>';
    })();
    var badges = pubs + htag +
      '<span class="dim ellip" style="max-width:230px" title="检定 ' + esc(npcCheckSummary(n)) + "（只有你看得见）" + '">检定 ' + esc(npcCheckSummary(n)) + "</span>" +
      lr +
      (meta.length ? '<span class="dim">' + meta.join(' · ') + "</span>" : '') +
      (!open && n.role ? '<span class="dim ellip" title="' + esc(String(n.role)) + '">' + esc(String(n.role).slice(0, 20)) + (String(n.role).length > 20 ? "…" : "") + '</span>' : '');
    /* 收起时徽章跟在名字后占一行；展开时徽章挪到名字下面一行，名字才有地方写全 */
    var row = '<div class="list-item" id="npcrow_' + n.id + '"><div class="head">' +
      '<span class="chev clue-toggle" data-act="open" data-id="' + n.id + '" title="展开/收起">' + (open ? '▾' : '▸') + '</span>' +
      '<input class="row-name" value="' + esc(n.name || "") + '" data-id="' + n.id + '" data-field="name" placeholder="NPC 名（点这里改名）" data-nametip="NPC名">' +
      (open ? '' : badges) +
      '<div class="spacer"></div>' +
      '<button class="sm ghost" data-act="check" data-id="' + n.id + '">检定▸</button>' +
      '<button class="sm danger" data-act="del" data-id="' + n.id + '">×</button></div>' +
      (open ? '<div class="metabar">' + badges + '</div>' : '');
    if (open) {
    var apHtml = (function () {
      var all = locPick();
      if (!all.length) return '<span class="dim">还没有地点 · 先到「地点」页添加</span>';
      /* 状态：0 玩家看得到 / 1 已分配但玩家看不到（隐藏、或地点自己没公开）/ 2 还没分配到这个地点 */
      var stOf = function (l) { var a = apMap[l.id]; if (a && a.visible && revLoc[l.id]) return 0; return a ? 1 : 2; };
      var ord = all.slice().sort(function (x, y) { var d = stOf(x) - stOf(y); return d !== 0 ? d : ((y.pub ? 1 : 0) - (x.pub ? 1 : 0)); });
      return ord.map(function (l) {
        var a = apMap[l.id], st = stOf(l), txt, tip;
        if (st === 0) { txt = " ✓公开"; tip = "玩家能在「" + l.name + "」看到他 · 点这里把他藏起来"; }
        else if (st === 1) { txt = a.visible ? " ·隐藏（地点未公开）" : " ·隐藏"; tip = "点这里让他立刻在「" + l.name + "」露面" + (a.visible ? "（公开这个地点）" : "（设为可见" + (l.pub ? "" : "，并公开这个地点") + "）"); }
        else { txt = " ＋未分配"; tip = "点这里让他立刻在「" + l.name + "」露面（分配到此地" + (l.pub ? "" : "，并公开这个地点") + "）"; }
        return '<span class="locvis"><span class="chip' + (st === 0 ? " on" : "") + '" data-act="' + (st === 0 ? "vis" : "pub") + '" data-id="' + n.id + '" data-loc="' + l.id + '" title="' + esc(tip) + '">' + esc(l.name || "（无名地点）") + txt + '</span>' +
          '<button class="sm ghost" data-act="only" data-id="' + n.id + '" data-loc="' + l.id + '" title="只在这里公开：这里露面，其他公开的地点一并收回">仅</button>' +
          (a ? '<button class="sm danger" data-act="apdel" data-id="' + n.id + '" data-loc="' + l.id + '" title="取消这个地点的分配">×</button>' : '') + '</span>';
      }).join(" ");
    })();
    var ckHtml = npcChecks(n).map(function (c) {
      return '<div class="npckrow" id="npck_' + c.id + '">' +
        '<input class="npck-name" value="' + esc(c.name || "") + '" data-ck="' + c.id + '" data-k="name" data-id="' + n.id + '" placeholder="检定什么（如 聆听 / 话术 / 闪避）">' +
        '<input class="npck-val" type="number" min="1" max="99" value="' + npcCheckVal(c) + '" data-ck="' + c.id + '" data-k="val" data-id="' + n.id + '" title="数值只有 KP 可见，玩家端不下发">' +
        '<button class="sm" data-cka="roll" data-id="' + n.id + '" data-ck="' + c.id + '" title="立即掷骰，结果作为系统提示同步给玩家">掷</button>' +
        '<button class="sm ghost" data-cka="priv" data-id="' + n.id + '" data-ck="' + c.id + '" title="私下掷：出目与数值只记在你本机，不发给玩家">私</button>' +
        '<button class="sm ghost" data-cka="panel" data-id="' + n.id + '" data-ck="' + c.id + '" title="送到掷骰面板，可加修正或奖惩骰">奖惩▸</button>' +
        '<button class="sm danger" data-cka="del" data-id="' + n.id + '" data-ck="' + c.id + '">×</button></div>';
    }).join("");
    row += '<input class="npc-role" value="' + esc(n.role || "") + '" data-id="' + n.id + '" data-field="role" placeholder="身份（这一行会下发给玩家）" style="margin-top:6px">' +
      '<div class="hint">名字与身份会下发给玩家；数值、🔒隐藏信息只有你看得见。</div>' +
      '<div class="row tight" style="margin-top:6px;gap:8px;align-items:center;flex-wrap:nowrap">' +
      '<input class="npc-hrole" value="' + esc(n.hrole || "") + '" data-id="' + n.id + '" data-field="hrole" placeholder="隐藏身份（如 深潜者混血）·可留空" style="flex:1 1 auto;min-width:0">' +
      '<label class="switch" style="flex:none" title="这一项独立于「他在哪个地点露面」：勾上才下发，玩家端凡出现他名字的地方都带（…）后缀"><input type="checkbox" data-hpub="' + n.id + '"' + (n.hpub ? " checked" : "") + '>' + (n.hpub ? "公开身份" : "仅你可见") + '</label></div>' +
      '<div class="hint">' + (n.hpub ? "已公开：他名字后会带「（" + esc(String(n.hrole || "").trim()) + "）」" : "未公开：这段文字不下发给玩家，玩家端只看到名字") + '；他在公开地点露面之前，记录里仍写「未知NPC」。</div>' +
      '<div style="margin-top:8px"><label>预填检定 · 只有你看得见数值，点「掷」即结算并写进日志</label>' + ckHtml +
      '<button class="sm ghost" data-cka="add" data-id="' + n.id + '">+ 检定</button></div>' +
      (function () {
        var ct = npcCt(n);
        var num = function (k, label, val, ph, tip) {
          return '<div class="cb-qty" style="width:auto"><label>' + label + '</label><input type="' + (k === "dmg" ? "text" : "number") + '" min="0" data-ct="' + k + '" data-id="' + n.id + '" value="' + val + '" placeholder="' + (ph || "") + '" title="' + esc(tip || "") + '"></div>';
        };
        return '<div class="row tight" style="margin-top:8px;gap:6px;flex-wrap:wrap;align-items:flex-end">' +
          '<div><label>战斗类型</label><span class="chip' + (ct.mob ? " on" : "") + '" data-act="mob" data-id="' + n.id + '" title="点一下切换：普通 NPC 一个人；路人 NPC 是一模一样的多个，各自掉血">' + (ct.mob ? "路人 NPC" : "普通 NPC") + '</span></div>' +
          (ct.mob ? '<div class="cb-qty"><label>人数</label><input type="number" min="1" data-ct="mobCount" data-id="' + n.id + '" value="' + (ct.mobCount == null ? "" : ct.mobCount) + '" placeholder="不限" title="开战时默认按这个人数展开；留空＝无上限，加入战斗时自己填"></div>' : '') +
          num("hpMax", "HP 上限", ct.hpMax, "", "打的就是这个数；只有你看得见") +
          num("dex", "敏捷 DEX", ct.dex, "", "先攻按它从大到小排；没填就是 0，垫底") +
          num("armor", "护甲", ct.armor, "", "每次受到的伤害先减掉它，减到 0 为止") +
          '<div style="width:96px"><label>伤害骰</label><input data-ct="dmg" data-id="' + n.id + '" value="' + esc(ct.dmg) + '" title="他打人掷这个表达式，如 1d6、1d8+1d4"></div>' +
          '<button class="sm ghost" data-act="cbadd" data-id="' + n.id + '" title="直接拉进战斗序列">⚔ 加入战斗</button></div>' +
          '<div class="hint">这几项只在本机和「掷骰 · 检定」页的先攻表里用，都不下发给玩家：玩家只看得到他的名字、身份和第几轮动了手。</div>';
      })() +
      '<textarea class="npc-stats" data-id="' + n.id + '" data-field="stats" placeholder="属性数值（仅 KP 可见，不下发）" style="margin-top:6px">' + esc(n.stats || "") + '</textarea>' +
      '<textarea class="npc-sec" data-id="' + n.id + '" data-field="secret" placeholder="🔒 隐藏信息（仅 KP 可见，绝不发给玩家，也不参与任何发出）" style="margin-top:6px">' + esc(n.secret || "") + '</textarea>' +
      '<div class="chips" style="margin-top:6px;flex-wrap:wrap">' + apHtml + '</div>' +
      '<div class="hint">点芯片就地切换：✓公开＝这里藏起他，·隐藏 / ＋未分配＝让他在这个地点露面，别处不用先收回。「仅」＝只在这里公开，别处一起收回。</div>' +
      '<div class="row tight" style="margin-top:6px;gap:6px;flex-wrap:nowrap"><select class="npcadd-loc" data-id="' + n.id + '" style="flex:1 1 90px;min-width:0">' + addOpts + '</select>' +
      '<button class="sm ghost npcadd-btn" data-id="' + n.id + '" style="flex:none" title="只把他挂到这个地点，先不对玩家公开">+分配（先藏着）</button>' +
      '<button class="sm ghost" data-act="puball" data-id="' + n.id + '" style="flex:none">全部公开</button>' +
      '<button class="sm ghost" data-act="pubnone" data-id="' + n.id + '" style="flex:none">全部收回</button></div>' +
      imgBlock("npc", n.id, n.imgs, true) +
      refChips(n.id, n.refs, proj, "npc", "scn") +
      refPicker(n.id, proj, "npc") +
      linesHtml(n.id, n.lines, "npc");
    }
    return row + '</div>';
  }).join("");
  host.querySelectorAll("[data-field]").forEach(function (el) { el.onchange = function () { var id = el.getAttribute("data-id"), k = el.getAttribute("data-field"), v = el.value; app.updNpc(id, k, v);
    /* 名字或隐藏身份一变，引用他的索引标签也要跟着重写一次全名 */
    if (k === "name" || k === "hrole") { var nn = findIn(state.scenario.npcs, id); renderNlComposer(); refreshRefLabels("n", id, npcPlain(nn)); if (k === "hrole") renderNpcs(); } }; });
  host.querySelectorAll("[data-hpub]").forEach(function (el) { el.onclick = function () { app.toggleNpcHpub(el.getAttribute("data-hpub"), el.checked); }; });
  host.querySelectorAll("[data-ck]").forEach(function (el) { el.onchange = function () { app.updNpcCheck(el.getAttribute("data-id"), el.getAttribute("data-ck"), el.getAttribute("data-k"), el.value); if (el.getAttribute("data-k") === "val") renderNpcs(); }; });
  host.querySelectorAll("[data-ct]").forEach(function (el) { el.onchange = function () { app.updNpcCt(el.getAttribute("data-id"), el.getAttribute("data-ct"), el.value); renderNpcs(); }; });
  host.querySelectorAll("[data-act]").forEach(function (el) { el.onclick = function () { var id = el.getAttribute("data-id"), a = el.getAttribute("data-act"), loc = el.getAttribute("data-loc");
    if (a === "open") app.toggleNpcOpen(id); else if (a === "check") app.npcQuickCheck(id); else if (a === "del") app.delNpc(id); else if (a === "vis") app.toggleNpcAppear(id, loc); else if (a === "apdel") app.delNpcAppear(id, loc);
    else if (a === "pub") { flashChip(publishNpcAt(id, loc)); renderNpcs(); } else if (a === "only") app.showNpcOnlyAt(id, loc);
    else if (a === "mob") app.setNpcMob(id); else if (a === "cbadd") app.cbAddNpc(id);
    else if (a === "puball") app.setNpcVisibleAll(id, true); else if (a === "pubnone") app.setNpcVisibleAll(id, false); }; });
  host.querySelectorAll("[data-cka]").forEach(function (el) { el.onclick = function () { var id = el.getAttribute("data-id"), a = el.getAttribute("data-cka"), cid = el.getAttribute("data-ck");
    if (a === "add") app.addNpcCheck(id); else if (a === "del") app.delNpcCheck(id, cid); else if (a === "roll") app.rollNpcCheck(id, cid);
    else if (a === "priv") app.rollNpcCheck(id, cid, true); else if (a === "panel") app.checkNpc(id, cid); }; });
  host.querySelectorAll(".npcadd-btn").forEach(function (b) { b.onclick = function () { var id = b.getAttribute("data-id"); var sel = host.querySelector('.npcadd-loc[data-id="' + id + '"]'); app.addNpcAppear(id, sel && sel.value); }; });
  bindRefControls(host, renderNpcs, function () {
    host.querySelectorAll("[data-field]").forEach(function (el) { app.updNpc(el.getAttribute("data-id"), el.getAttribute("data-field"), el.value); });
    host.querySelectorAll("[data-ck]").forEach(function (el) { app.updNpcCheck(el.getAttribute("data-id"), el.getAttribute("data-ck"), el.getAttribute("data-k"), el.value); });
    host.querySelectorAll("[data-ct]").forEach(function (el) { app.updNpcCt(el.getAttribute("data-id"), el.getAttribute("data-ct"), el.value); });
  });
  bindLines(host);
  bindImgs(host);
}
app.addNpc = function () {
  state.scenario.npcs = state.scenario.npcs || [];
  var n = { id: uid(), refs: [], name: "新 NPC", role: "", hrole: "", hpub: false, stats: "", checks: [], appear: [], secret: "", lines: [], open: true };
  state.scenario.npcs.push(n); save(); renderNpcs(); focusRowName("npcrow_" + n.id);
};
/* NPC 预填检定：技能名 + 数值只存在 KP 本机，快照与日志都不带数值 */
function npcChecks(n) {
  n.checks = n.checks || [];
  if (!n.checks.length && n.skill != null) { n.checks.push({ id: uid(), name: "", val: clamp(+n.skill || 50, 1, 99) }); n.skill = null; save(); }
  return n.checks;
}
function npcCheckOf(n, cid) { return n ? npcChecks(n).filter(function (c) { return c.id === cid; })[0] : null; }
function npcCheckLabel(ck) { var s = ((ck && ck.name) || "").trim(); return s || "检定"; }
function npcCheckVal(ck) { return clamp(+(ck && ck.val) || 50, 1, 99); }
function npcCheckSummary(n) {
  var list = npcChecks(n);
  return list.length ? list.map(function (c) { return npcCheckLabel(c) + " " + npcCheckVal(c); }).join(" · ") : "未预填检定";
}
app.addNpcCheck = function (id) {
  var n = findIn(state.scenario.npcs, id); if (!n) return;
  var ck = { id: uid(), name: "", val: 50 }; npcChecks(n).push(ck); n.open = true; save(); renderNpcs();
  var row = $("npck_" + ck.id); if (row) { row.scrollIntoView({ behavior: "smooth", block: "nearest" }); var f = row.querySelector(".npck-name"); if (f) f.focus(); }
};
app.updNpcCheck = function (id, cid, k, v) {
  var ck = npcCheckOf(findIn(state.scenario.npcs, id), cid); if (!ck) return;
  ck[k] = k === "val" ? npcCheckVal({ val: v }) : v; save();
};
app.delNpcCheck = function (id, cid) {
  var n = findIn(state.scenario.npcs, id); if (!n) return;
  n.checks = npcChecks(n).filter(function (c) { return c.id !== cid; }); save(); renderNpcs();
};
app.rollNpcCheck = function (id, cid, priv) {
  var n = findIn(state.scenario.npcs, id); if (!n) return;
  var ck = npcCheckOf(n, cid);
  if (!ck) { flashChip("先给这条 NPC 预填检定（技能名 + 数值）", true); return; }
  var target = npcCheckVal(ck), r = rollPercentile("normal"), j = judge(target, r.val);
  n.lastRoll = { label: npcCheckLabel(ck), roll: r.val, target: target, verdict: j.label, ok: j.level !== "fail" && j.level !== "fumble", priv: !!priv };
  var e = logAdd("dice", npcLogName(n) + " 检定 " + esc(npcCheckLabel(ck)) + " 掷 " + r.val + "/" + target + " " + j.label, null, null, "KP");
  if (priv) { e.priv = true; flashChip("私下掷：这条只在你自己的记录里，没有发给玩家"); }
  else if (!npcIsPublic(n)) flashChip("「" + (n.name || "无名 NPC") + npcHrole(n) + "」还没公开：这条记录与导出日志里都只写「未知NPC」", true);
  save(); renderNpcs(); renderPool(); publishNow();
};
app.npcQuickCheck = function (id) {
  var n = findIn(state.scenario.npcs, id); if (!n) return;
  var ck = npcChecks(n)[0];
  if (!ck) { app.addNpcCheck(id); flashChip("已加一条空检定：填好技能名与数值，再点「掷」", true); return; }
  app.rollNpcCheck(id, ck.id);
};
app.checkNpc = function (id, cid) {
  var n = findIn(state.scenario.npcs, id); if (!n) return;
  var ck = cid ? npcCheckOf(n, cid) : npcChecks(n)[0];
  if (!ck) { app.addNpcCheck(id); flashChip("先给这条 NPC 预填检定（技能名 + 数值）", true); return; }
  /* 直接落到检定页的「鉴定 NPC + 技能」两个下拉上，不再把名字塞进检定描述（描述是发给玩家看的） */
  var ns = $("dcNpc"); if (ns) ns.value = n.id;
  switchTab("dice"); fillSkillSelect();
  var sel = $("dcSkill"); if (sel) sel.value = "npck:" + ck.id + "|" + npcCheckVal(ck);
  $("dcTarget").value = npcCheckVal(ck); if ($("dcMod")) $("dcMod").value = 0;
  syncTargetFromSkill(true);
  syncSanInline();
  flashChip("已把「" + (n.name || "无名 NPC") + npcHrole(n) + "」的「" + npcCheckLabel(ck) + "」带入检定页，可叠修正或改奖惩骰后掷" + (npcIsPublic(n) ? "" : "；他还没公开，记录里写「未知NPC」"));
};
app.toggleNpcOpen = function (id) { var n = findIn(state.scenario.npcs, id); if (n) { n.open = !n.open; save(); renderNpcs(); if (n.open) { var el = $("npcrow_" + id); if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" }); } } };
/* 隐藏身份的公开开关：与「他在哪个地点露面」互不相干，默认不公开。
   只在公开的这一刻落一条系统提示；收回时不落笔——日志是历史，写一次「收回了（深潜者混血）」等于把内容又发给玩家一遍。 */
app.toggleNpcHpub = function (id, on) {
  var n = findIn(state.scenario.npcs, id); if (!n) return;
  if (on && !String(n.hrole || "").trim()) { flashChip("先填上隐藏身份，再决定公不公开", true); renderNpcs(); return; }
  n.hpub = !!on;
  save();
  if (on) logShow("🔓 公开了「" + esc(n.name || "无名 NPC") + npcHtag(n) + "」的隐藏身份");
  else flashChip("已对玩家收回「" + (n.name || "无名 NPC") + "」的隐藏身份", true);
  renderNpcs(); renderPool(); publishNow();
};
app.toggleAllNpcs = function () {
  var list = state.scenario.npcs || []; if (!list.length) return;
  var open = list.some(function (n) { return !n.open; });
  list.forEach(function (n) { n.open = open; }); save(); renderNpcs();
  flashChip(open ? "已展开全部 NPC" : "已收起全部 NPC");
};
app.addNpcAppear = function (nid, lid) {
  if (!lid) { ui.tell("请先在左侧添加地点，再分配 NPC"); return; }
  var n = findIn(state.scenario.npcs, nid); if (!n) return; n.appear = n.appear || [];
  if (n.appear.some(function (a) { return a.loc === lid; })) { ui.tell("该 NPC 已在此地点"); return; }
  n.appear.push({ loc: lid, visible: false }); save(); renderNpcs();
};
app.toggleNpcAppear = function (nid, lid) {
  var n = findIn(state.scenario.npcs, nid); if (!n) return;
  var a = (n.appear || []).filter(function (x) { return x.loc === lid; })[0]; if (!a) return;
  var wasPub = kpRefTargetStatus("n", nid).isPub;
  a.visible = !a.visible;
  var l = findIn(state.scenario.locations, lid) || {};
  logShow(npcSeenNote(n, a.visible, [l.name]));
  save(); renderNpcs(); renderPool(); publishNow();
  if (!wasPub && kpRefTargetStatus("n", nid).isPub) {
    kpPromptCascadeForRevealed([{ t: "n", id: nid, ctxLocId: lid }], {
      sourceLabel: "NPC：" + (n.name || "无名 NPC") + npcHtag(n),
      ctxLocId: lid
    });
  }
};
app.delNpcAppear = function (nid, lid) { var n = findIn(state.scenario.npcs, nid); if (!n) return; n.appear = (n.appear || []).filter(function (x) { return x.loc !== lid; }); save(); renderNpcs(); };
app.setNpcVisibleAll = function (nid, on) {
  var n = findIn(state.scenario.npcs, nid); if (!n) return;
  var ap = n.appear || [];
  if (!ap.length) { flashChip("这条 NPC 还没分配到地点：先在上面选地点，玩家才看得到", true); return; }
  var changed = ap.filter(function (a) { return !!a.visible !== on; });
  if (!changed.length) { flashChip(on ? "该 NPC 在所有已分配地点都已经是可见的" : "该 NPC 本来就没对玩家公开", true); return; }
  var wasPub = kpRefTargetStatus("n", nid).isPub;
  ap.forEach(function (a) { a.visible = on; });
  logShow(npcSeenNote(n, on, locNamesOf(changed)));
  save(); renderNpcs(); renderPool(); publishNow();
  if (on && !wasPub && kpRefTargetStatus("n", nid).isPub) {
    kpPromptCascadeForRevealed([{ t: "n", id: nid }], {
      sourceLabel: "NPC：" + (n.name || "无名 NPC") + npcHtag(n)
    });
  }
};
/* 「仅」：只在这个地点露面——这里公开，其他已公开的地点一起收回，省得先收回再挑 */
app.showNpcOnlyAt = function (nid, lid) {
  var n = findIn(state.scenario.npcs, nid); if (!n || !lid) return;
  var l = findIn(state.scenario.locations, lid);
  var locWasRev = !!(l && l.revealed);
  var npcWasPub = kpRefTargetStatus("n", nid).isPub;
  var others = (n.appear || []).filter(function (a) { return a.loc !== lid && a.visible; });
  var names = locNamesOf(others);
  if (others.length) logShow(npcSeenNote(n, false, names));
  others.forEach(function (a) { a.visible = false; });
  var msg = publishNpcAtCore(nid, lid);
  flashChip(msg + (others.length ? "；同时收回 " + others.length + " 个地点：" + names.filter(Boolean).map(function (s) { return "「" + s + "」"; }).join("、") : "；他没有别处需要收回"));
  var newly = [];
  if (!locWasRev && l) newly.push({ t: "l", id: lid, ctxLocId: lid });
  if (!npcWasPub) newly.push({ t: "n", id: nid, ctxLocId: lid });
  if (newly.length) {
    kpPromptCascadeForRevealed(newly, {
      sourceLabel: "NPC：" + (n.name || "无名 NPC") + npcHtag(n),
      ctxLocId: lid
    });
  }
};

/* ---- PL-local encounter memory ---- */
function encLoad() { try { return JSON.parse(localStorage.getItem(ENC_KEY) || "{}"); } catch (e) { return {}; } }
function encSave(o) { try { localStorage.setItem(ENC_KEY, JSON.stringify(o)); } catch (e) {} if (typeof scheduleCloudBackup === "function") scheduleCloudBackup(); }
function encHas(npcId) { var inv = activeInv(); if (!inv) return null; var o = encLoad(); return (o[inv.id] && o[inv.id][npcId]) || null; }
/* NPC 一被 KP 公开出来就自动进「已遇见过的 NPC」，之后无论隐藏都留在名单里。
   seen 累积“这货在哪些地点露过脸（含地点名）”，地点后来被收回也还能显示“曾在：…”。 */
function encAutoMeet(p, inv) {
  if (!inv) return;
  var o = encLoad(); o[inv.id] = o[inv.id] || {}; var m = o[inv.id]; var changed = false;
  (p.npcs || []).forEach(function (n) {
    var locs = (n.appear || []).map(function (a) { return a.loc; });
    var e = m[n.id];
    if (!e) { m[n.id] = { note: "", ts: Date.now(), name: n.name || "NPC", refs: [], locs: locs, seen: {} }; e = m[n.id]; changed = true; }
    if (e.name !== n.name) { e.name = n.name || e.name; changed = true; }
    if ((e.locs || []).join(",") !== locs.join(",")) { e.locs = locs; changed = true; }
    e.seen = e.seen || {};
    locs.forEach(function (id) {
      if (e.seen[id]) return;
      var l = p.locations.filter(function (x) { return x.id === id; })[0] || {};
      e.seen[id] = l.name || "?"; changed = true;
    });
  });
  if (changed) encSave(o);
}
/* 私有笔记的图片：只写 ENC_KEY（本机），绝不进 state、不上行 */
function encEach(fn){ var o = encLoad(); Object.keys(o).forEach(function (k) { var m = o[k] || {}; Object.keys(m).forEach(function (nid) { fn(m[nid]); }); }); }
function encWriteBack(npcId, rec) {
  var inv = activeInv(); if (!inv) return;
  var o = encLoad(); if (!o[inv.id] || !o[inv.id][npcId]) return;
  o[inv.id][npcId].imgs = (rec && rec.imgs) || [];
  encSave(o);
}
app.encNote = function (npcId, text) {
  var inv = activeInv(); if (!inv) return; var o = encLoad(); if (!o[inv.id] || !o[inv.id][npcId]) return;
  o[inv.id][npcId].note = text; encSave(o);
};
app.expLocChanged = function () { renderExplore(); };
app.expJumpClue = function (id) {
  var el = $("expclue_" + id);
  if (!el) { flashChip("该线索当前不可见", true); return; }
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.style.boxShadow = "0 0 0 2px var(--gold2)";
  setTimeout(function () { el.style.boxShadow = ""; }, 1200);
};
app.expJumpLoc = function (id) {
  var sel = $("expLoc"); if (!sel) return;
  var has = [].some.call(sel.options, function (o) { return o.value === id; });
  if (!has) { flashChip("该地点当前不可见", true); return; }
  sel.value = id; app.expLocChanged();
  var box = $("expNpcs"); if (box) box.scrollIntoView({ behavior: "smooth", block: "center" });
  flashChip("已跳转到地点");
};

function refInfo(ref, p) {
  if (ref.t === "c") {
    var c = (p.clues || []).filter(function (x) { return x.id === ref.id; })[0] || {};
    return { kind: "线索", label: c.title || "（已失效）", ok: !!c.title };
  }
  if (ref.t === "n") {
    var n = (p.npcs || []).filter(function (x) { return x.id === ref.id; })[0] || {};
    return { kind: "NPC", label: (n.name || "（已失效）") + npcHrole(n), ok: !!n.name };
  }
  var l = (p.locations || []).filter(function (x) { return x.id === ref.id; })[0] || {};
  return { kind: "地点", label: l.name || "（已失效）", ok: !!l.name };
}
function refChips(ownerId, refs, p, delKind, ctx, own) {
  refs = refs || []; if (!refs.length) return "";
  ctx = ctx || "scn";
  /* own = 这条索引是 PL 自己挂的私有标注：只存本机、只标“我”，永远不走网络 */
  var s = '<div class="row" style="margin-top:6px;align-items:center;flex-wrap:wrap"><span class="dim">' + (own ? "我的标注（只你可见）：" : "索引跳转：") + "</span>";
  refs.forEach(function (r, i) {
    var info = refInfo(r, p);
    var isPriv = !own && r.pub === false;
    var waitTarget = !own && !isPriv && isKpSide() && !kpRefTargetStatus(r.t, r.id).isPub;
    var op = info.ok ? "" : ";opacity:.5";
    var lab = info.kind + "：" + info.label;
    var cls = "chip" + (own ? " own" : (isPriv ? " ref-priv" : ""));
    var pre = own ? "✎ " : (isPriv ? "🔒 " : "");
    var suf = waitTarget ? " ·待目标公开" : "";
    var canTogglePub = !own && delKind && delKind !== "note" && isKpSide();
    var tipTitle = lab + (isPriv ? "（仅KP可见，未公开给PL）" : waitTarget ? "（引用已公开，目标条目尚未公开，玩家暂不可见）" : "");
    s += '<span class="refpair"><span class="' + cls + '" style="cursor:pointer' + op + '" data-jump="' + ctx + '|' + r.t + '|' + r.id + '" title="' + esc(tipTitle) + '">' + pre + esc(lab + suf) + "</span>" +
      (canTogglePub ? '<button class="sm ghost" data-togref="' + delKind + "|" + ownerId + "|" + i + '" title="' + (isPriv ? '点击公开此关联引用给 PL' : '点击隐藏此关联引用（仅KP可见）') + '" style="padding:2px 6px">' + (isPriv ? "👁" : "🔒") + "</button>" : "") +
      (delKind ? '<button class="sm ghost" data-delref="' + delKind + "|" + ownerId + "|" + i + '" title="移除该索引" style="padding:2px 7px">×</button>' : "") + "</span>";
  });
  return s + "</div>";
}
function refPicker(ownerId, p, addKind, label) {
  var s = '<div class="row" style="margin-top:8px;align-items:flex-end"><div style="flex:1;min-width:180px"><label>' + (label || "给这条内容挂上 地点 / 线索 / NPC 索引（点索引即可跳转）") + "</label>";
  /* owner 本身是地点时，NPC 的公开状态就看他在这个地点露没露脸——顺带公开时也以这个地点为准 */
  s += '<select data-addref="' + addKind + "|" + ownerId + '">' + pickOptHtml(pubPick(p, addKind === "loc" ? ownerId : null), '<option value="">— 选择要跳转的目标 —</option>');
  return s + "</select></div></div>";
}
function bindRefControls(host, rerender, flush) {
  host.querySelectorAll("[data-jump]").forEach(function (c) { c.onclick = function () { var a = c.getAttribute("data-jump").split("|"); app.jmp(a[0], a[1], a[2]); }; });
  host.querySelectorAll("[data-addref]").forEach(function (s) {
    s.onchange = function () {
      var v = s.value; if (!v) return;
      s.value = "";
      var a = v.split(":");
      var o = s.getAttribute("data-addref").split("|");
      if (flush) flush();
      app.addIndexRef(o[0], o[1], a[0], a[1], rerender);
    };
  });
  host.querySelectorAll("[data-togref]").forEach(function (b) { b.onclick = function () { var o = b.getAttribute("data-togref").split("|"); if (flush) flush(); app.toggleIndexRefPub(o[0], o[1], parseInt(o[2], 10), rerender); }; });
  host.querySelectorAll("[data-delref]").forEach(function (b) { b.onclick = function () { var o = b.getAttribute("data-delref").split("|"); if (flush) flush(); app.delIndexRef(o[0], o[1], parseInt(o[2], 10)); if (rerender) rerender(); }; });
}
var SCN_ARR = { loc: "locations", clue: "clues", npc: "npcs" };
app.addIndexRef = function (kind, ownerId, t, id, onDone) {
  if (kind === "note") {
    var inv = activeInv(); if (!inv) return; var o = encLoad(); var e = o[inv.id] && o[inv.id][ownerId]; if (!e) return;
    e.refs = e.refs || [];
    if (!e.refs.some(function (r) { return r.t === t && r.id === id; })) { e.refs.push({ t: t, id: id }); encSave(o); }
    if (typeof onDone === "function") onDone();
    return;
  }
  var arrName = SCN_ARR[kind]; if (!arrName) return;
  var it = findIn(state.scenario[arrName] || [], ownerId); if (!it) return;
  if ((it.refs || []).some(function (r) { return r.t === t && r.id === id; })) {
    flashChip("该跳转引用已存在");
    return;
  }
  var srcPrefix = kind === "loc" ? "l" : kind === "clue" ? "c" : "n";
  var srcLabel = (kind === "loc" ? "地点：" : kind === "clue" ? "线索：" : "NPC：") + (it.name || it.title || "当前条目");
  kpConfirmAddRef({
    sourceLabel: srcLabel,
    sourceKey: srcPrefix + ":" + ownerId,
    ctxLocId: kind === "loc" ? ownerId : null,
    t: t,
    id: id
  }, function (isPublic, info, published, keptPriv) {
    it.refs = it.refs || [];
    if (!it.refs.some(function (r) { return r.t === t && r.id === id; })) it.refs.push({ t: t, id: id, pub: !!isPublic });
    save(); publishNow();
    if (published && published.length) renderAll();
    else if (typeof onDone === "function") onDone();
    if (!isPublic) flashChip("🔒 已建立跳转引用（暂不公开，仅 KP 可见）");
    else if (published && published.length) flashChip("👁 已建立公开引用，并顺带公开 " + published.length + " 项关联内容给 PL");
    else if (keptPriv && keptPriv.length) flashChip("👁 已建立公开引用（关联目标保持暂不公开，待手动公开后对 PL 生效）");
    else flashChip("👁 已建立跳转引用并公开给 PL");
  });
};
app.toggleIndexRefPub = function (kind, ownerId, idx, onDone) {
  if (!isKpSide()) return;
  var arrName = SCN_ARR[kind]; if (!arrName) return;
  var it = findIn(state.scenario[arrName] || [], ownerId);
  if (!it || !Array.isArray(it.refs) || !it.refs[idx]) return;
  var r = it.refs[idx];
  if (r.pub !== false) {
    r.pub = false;
    save(); publishNow();
    if (typeof onDone === "function") onDone();
    flashChip("🔒 该跳转引用已设为仅 KP 可见");
    return;
  }
  var srcPrefix = kind === "loc" ? "l" : kind === "clue" ? "c" : "n";
  kpConfirmPublishExistingRef({
    sourceKey: srcPrefix + ":" + ownerId,
    ctxLocId: kind === "loc" ? ownerId : null,
    t: r.t,
    id: r.id
  }, function (published, keptPriv) {
    r.pub = true;
    save(); publishNow();
    if (published && published.length) renderAll();
    else if (typeof onDone === "function") onDone();
    if (published && published.length) flashChip("👁 已公开此引用，并顺带公开 " + published.length + " 项关联内容给 PL");
    else if (keptPriv && keptPriv.length) flashChip("👁 已设为公开引用（关联目标保持暂不公开，待手动公开后生效）");
    else flashChip("👁 该跳转引用已公开给 PL");
  });
};
app.delIndexRef = function (kind, ownerId, idx) {
  if (kind === "note") {
    var inv = activeInv(); if (!inv) return; var o = encLoad(); var e = o[inv.id] && o[inv.id][ownerId]; if (e && e.refs) { e.refs.splice(idx, 1); encSave(o); }
    return;
  }
  var arrName = SCN_ARR[kind]; if (!arrName) return;
  var it = findIn(state.scenario[arrName] || [], ownerId); if (it && it.refs) it.refs.splice(idx, 1);
  save(); publishNow();
};
app.jmp = function (ctx, t, id) {
  if (ctx !== "scn") { if (t === "c") app.expJumpClue(id); else if (t === "l") app.expJumpLoc(id); else expJumpNpc(id); return; }
  if (typeof switchTab === "function") switchTab("scenario");
  if (t === "n" && typeof NPCHF !== "undefined" && NPCHF !== "all") { NPCHF = "all"; renderNpcs(); }
  /* 线索 / NPC 默认收起：跳过来时先展开，否则只能看到一行标题 */
  if (t === "c") { var cc = findIn(state.scenario.clues, id); if (cc && !cc.open) { cc.open = true; save(); renderClues(); } }
  if (t === "n") { var nn = findIn(state.scenario.npcs, id); if (nn && !nn.open) { nn.open = true; save(); renderNpcs(); } }
  var pre = { c: "cluerow_", l: "locrow_", n: "npcrow_" }[t];
  var el = $(pre + id);
  if (!el) { flashChip("目标已被删除或当前不可见", true); return; }
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.style.boxShadow = "0 0 0 2px var(--gold2)";
  setTimeout(function () { el.style.boxShadow = ""; }, 1200);
};
function expJumpNpc(id) {
  var p = publicProject();
  var n = (p.npcs || []).filter(function (x) { return x.id === id; })[0];
  var locs = n ? (n.appear || []).map(function (a) { return a.loc; }) : [];
  switchTab("explore");
  expOpenSet(id, true);   /* 收起状态跳过来只会看到一行标题，先摊开 */
  var sel = $("expLoc");
  var hit = locs.filter(function (l) { return sel && l === sel.value; })[0] || locs[0] || "";
  if (sel && hit && [].some.call(sel.options, function (o) { return o.value === hit; })) { sel.value = hit; app.expLocChanged(); }
  function light(el, msg) {
    if (!el) { if (msg) flashChip(msg, true); return false; }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.style.boxShadow = "0 0 0 2px var(--gold2)";
    setTimeout(function () { el.style.boxShadow = ""; }, 1200);
    return true;
  }
  if (light($("expnpc_" + id))) return;
  expOpenSet("met_" + id, true); renderExplore();
  if (!light($("expmet_" + id))) flashChip("该 NPC 当前不可见", true);
  else flashChip("这个 NPC 现在没在任何公开地点，已带你回到“已遇见过的 NPC”里的那条");
}
function renderExplore() {
  var host = $("view-explore"); if (!host) return;
  var p = publicProject();
  var inv = activeInv();
  encAutoMeet(p, inv);
  var elInv = $("expSelInv"); if (elInv) elInv.textContent = inv ? ("当前角色：" + invPlain(inv)) : "（请先在“调查员”里选择当前角色，才能写下与该 NPC 的记录）";
  $("expClues").innerHTML = p.clues.length ? p.clues.map(function (c) {
    return '<div class="list-item" id="expclue_' + c.id + '"><div class="head"><b>' + esc(c.title) + "</b></div>" +
      '<div class="dim" style="white-space:pre-wrap;margin-top:4px">' + esc(c.text || "") + "</div>" +
      imgBlock("clue", c.id, c.imgs, false) + refChips(c.id, c.refs, p, null, "exp") + "</div>";
  }).join("") : '<div class="empty">暂无公开线索</div>';
  var sel = $("expLoc");
  var selLoc = "";
  if (sel) {
    var cur = sel.value;
    sel.innerHTML = '<option value="">— 选择地点 —</option>' + p.locations.map(function (l) { return '<option value="' + l.id + '">' + esc(l.name) + "</option>"; }).join("");
    if (cur && p.locations.some(function (l) { return l.id === cur; })) sel.value = cur;
    selLoc = sel.value;
  }
  var descBox = $("expLocDesc");
  if (descBox) {
    var here = selLoc ? (p.locations.filter(function (l) { return l.id === selLoc; })[0] || null) : null;
    if (!selLoc) descBox.innerHTML = '<span class="dim">先选一个已公开的地点，查看它的描述与相关索引。</span>';
    else if (here) {
      var dh = "";
      if (here.desc) dh += '<div class="disp-desc" style="white-space:pre-wrap">' + esc(here.desc) + "</div>";
      else dh += '<span class="dim">（该地点暂无公开描述）</span>';
      if (here.map && here.map.imgId) {
        dh += '<div class="loc-map-bar"><span class="dim">🗺 此地点有互动地图（含定位标记' + ((here.map.fog && here.map.fog.enabled) ? '与探索迷雾' : '') + '）</span><div class="spacer"></div><button class="sm" onclick="app.openLocMap(\'' + here.id + '\')">🗺 查看互动地图 ▸</button></div>';
      }
      descBox.innerHTML = dh + imgBlock("loc", here.id, here.imgs, false) + refChips(here.id, here.refs, p, null, "exp");
    } else descBox.innerHTML = "";
  }
  var atLoc = p.npcs.filter(function (n) { return n.appear.some(function (a) { return a.loc === selLoc; }); });
  var npcBox = $("expNpcs");
  if (npcBox) {
    npcBox.innerHTML = selLoc ? (atLoc.length ? atLoc.map(function (n) {
      var met = encHas(n.id);
      var open = !!EXPOPEN[n.id];
      var meta = [];
      if ((n.imgs || []).length) meta.push(n.imgs.length + " 图");
      if ((n.refs || []).length) meta.push(n.refs.length + " 索引");
      if (met && ((met.imgs || []).length || String(met.note || "").trim())) meta.push((met.imgs || []).length ? "记录 " + met.imgs.length + " 图" : "有记录");
      var extra = "";
      var imgHtml = imgBlock("npc", n.id, n.imgs, false);
      if (imgHtml) extra += '<div class="dim" style="margin-top:4px">图片：</div>' + imgHtml;
      extra += '<div class="dim" style="margin-top:4px">公开索引（KP 挂的，大家都能看到）：</div>' + (n.refs && n.refs.length ? refChips(n.id, n.refs, p, null, "exp") : '<span class="dim">无</span>');
      if (met && canAct()) extra += '<textarea data-note="' + n.id + '" placeholder="与该 NPC 的记录 / 对话…（只存本机，不回传 KP）" style="margin-top:6px">' + esc(met.note || "") + "</textarea>" + refPicker(n.id, p, "note", "给我自己挂一条标注（只存你本机，KP 和其他玩家都看不见）") + (met.refs && met.refs.length ? refChips(n.id, met.refs, p, "note", "exp", true) : "") + imgBlock("enc", n.id, met.imgs, true);
      return '<div class="list-item' + (met ? " reveal-on" : "") + '" id="expnpc_' + n.id + '"><div class="head">' +
        '<b class="clue-toggle" data-expopen="' + n.id + '">' + (open ? "▾ " : "▸ ") + esc(n.name) + npcHtag(n) + '</b><span class="dim"> ' + esc(n.role || "") + '</span>' +
        (meta.length ? '<span class="dim">' + meta.join(' · ') + '</span>' : '') +
        '<div class="spacer"></div>' +
        '<span class="dim" style="flex:none">' + (met ? "✓ 已遇见" : "未记录") + "</span></div>" + (open ? extra : "") + "</div>";
    }).join("") : '<div class="empty">此地点暂无对调查员可见的 NPC</div>') : '<div class="empty">先选一个已公开的地点</div>';
    npcBox.querySelectorAll("[data-expopen]").forEach(function (b) { b.onclick = function () { var id = b.getAttribute("data-expopen"); expOpenToggle(id, "expnpc_" + id); }; });
    npcBox.querySelectorAll("[data-note]").forEach(function (ta) { ta.onchange = function () { app.encNote(ta.getAttribute("data-note"), ta.value); flashChip("已记录"); renderExplore(); }; });
  }
  var metBox = $("expMet");
  if (metBox) {
    var o = encLoad(); var mine = (inv && o[inv.id]) ? o[inv.id] : {};
    var arr = Object.keys(mine).map(function (id) { return { id: id, d: mine[id] }; });
    metBox.innerHTML = arr.length ? arr.map(function (m) {
      var npc = p.npcs.filter(function (x) { return x.id === m.id; })[0];
      var live = npc ? (npc.appear || []).map(function (a) { return a.loc; }) : [];
      var liveNames = live.map(function (id) { return (p.locations.filter(function (x) { return x.id === id; })[0] || {}).name || "?"; });
      var seenNames = Object.keys(m.d.seen || {}).map(function (id) { return m.d.seen[id]; });
      /* 关联地点跟着 KP 当前的公开状态走：某地点从隐藏变可见就多一处；全被收回时退回“曾在”。 */
      var where = liveNames.length ? "在：" + liveNames.map(function (s) { return esc(s); }).join(" / ")
        : (seenNames.length ? "曾在：" + seenNames.map(function (s) { return esc(s); }).join(" / ") : "");
      var open = !!EXPOPEN["met_" + m.id];
      var note = String(m.d.note || "");
      var meta = [];
      if ((m.d.imgs || []).length) meta.push(m.d.imgs.length + " 图");
      if ((m.d.refs || []).length) meta.push(m.d.refs.length + " 索引");
      var row = '<div class="list-item" id="expmet_' + m.id + '"><div class="head">' +
        '<b class="clue-toggle" data-metopen="' + m.id + '">' + (open ? "▾ " : "▸ ") + esc(m.d.name || "NPC") + (npc ? npcHtag(npc) : "") + '</b>' +
        (where ? '<span class="dim">' + where + "</span>" : "") +
        (!liveNames.length ? '<span class="dim">（现在哪里都不公开）</span>' : "") +
        (meta.length ? '<span class="dim">' + meta.join(" · ") + "</span>" : "") +
        (!open ? '<span class="dim ellip"' + (note ? ' title="' + esc(note) + '"' : '') + '>' + (note ? esc(note.slice(0, 20)) + (note.length > 20 ? "…" : "") : "（还没有记录，点开写两句）") + "</span>" : "") +
        '<div class="spacer"></div>' +
        '<button class="sm ghost" data-metjump="' + m.id + '" title="' + (liveNames.length ? "跳到该 NPC 当前公开的地点并定位" : "该 NPC 目前没在任何公开地点") + '">跳转▸</button></div>';
      if (open) {
        /* 记录正文只在这里“看”，写还是在上面的地点卡里写：两处都能写会互相覆盖 */
        row += '<div class="dim" style="white-space:pre-wrap;margin-top:4px">' + (note ? esc(note) : "（还没有记录，到上面地点卡里点这个名字就能写）") + "</div>" +
          refChips(m.id, m.d.refs, p, "note", "exp", true) + imgBlock("enc", m.id, m.d.imgs, true);
      }
      return row + "</div>";
    }).join("") : '<span class="dim">还没有标记遇见过的 NPC</span>';
    metBox.querySelectorAll("[data-metjump]").forEach(function (b) { b.onclick = function () { expJumpNpc(b.getAttribute("data-metjump")); }; });
    metBox.querySelectorAll("[data-metopen]").forEach(function (b) { b.onclick = function () { expOpenToggle("met_" + b.getAttribute("data-metopen"), "expmet_" + b.getAttribute("data-metopen")); }; });
  }
  bindRefControls(host, renderExplore, function () {
    host.querySelectorAll("[data-note]").forEach(function (ta) { app.encNote(ta.getAttribute("data-note"), ta.value); });
  });
  var lg = state.log.filter(function (e) { return !e.priv; });
  $("expHist").innerHTML = lg.length ? lg.map(function (e) {
    return '<div class="li ' + (e.kind || "note") + '"><span class="t">' + e.t + '</span>' + vtTag(e) + '<span>' + (isSpeech(e) ? "[" + esc(e.byName || "?") + "] " : "") + e.text + "</span>" + (e.imgs && e.imgs.length ? imgBlock("log", e.id, e.imgs, false) : "") + (e.refs && e.refs.length ? refChips(e.id, e.refs, p, null, "exp") : "") + "</div>";
  }).join("") : '<span class="dim">暂无记录</span>';
  bindImgs(host);
  var hc = $("expHistCount"); if (hc) hc.textContent = lg.length + " 条";
}
/* ---- 跑团对话：KP↔PL 实时交流，所说即跑团记录（区别于场外聊天）；可挂地点/线索/NPC 索引跳转 ---- */
var NLREFS = [];
var NLIMGS = [];
var TALK_KINDS = { note: 1, dice: 1, san: 1, burn: 1, op: 1 };
var TALK_TAGS = { dice: "🎲 骰点", san: "🧠 SanCheck", burn: "🔥 燃运", op: "🛠 操作" };
function talkThread() {
  var box = $("playTalk"); if (!box) return;
  var p = scnProj(); ensureTags();
  var msgs = state.log.filter(function (e) {
    /* 🔒 只你可见的条目（如 NPC 私掷）属于 KP 自己的记录，只出现在「日志 · 存档」，不进跑团对话 */
    return !e.priv && TALK_KINDS[e.kind];
  }).slice(0, 120).reverse();
  if (!msgs.length) { box.innerHTML = '<span class="dim">还没有内容。KP 与 PL 在这里说的话、发的图片，以及每次掷骰检定 / SanCheck / 战斗伤害 / 燃运 / 理智与状态改属的结果，都会实时同步给对方，并计入跑团记录。</span>'; return; }
  box.innerHTML = msgs.map(function (e) {
    var mine = (e.by === NET.id);
    var tag = TALK_TAGS[e.kind] ? ('<span class="rolltag">' + TALK_TAGS[e.kind] + "</span>") : "";
    var imgs = (e.imgs && e.imgs.length ? imgBlock("log", e.id, e.imgs, false) : "");
    var refs = (e.refs && e.refs.length ? refChips(e.id, e.refs, p, null, "exp") : "");
    /* 只有 KP/PL 真正“说出口”的句子才带发言人；骰点、燃运、进出场等系统提示居中、不署名 */
    if (!isSpeech(e)) {
      return '<div class="chat-sys"><div class="sysbox">' + tag + e.text + '<span class="t">' + e.t + "</span>" + vtTag(e) + imgs + "</div></div>" + refs;
    }
    var nm = e.byName ? esc(e.byName) : (mine ? "我" : "对方");
    return '<div class="chat-row' + (mine ? " me" : "") + '"><div class="chat-meta">' + nm + " · " + e.t + (typeof e.vt === "number" ? " · " + clockText(e.vt) : "") + "</div>" +
      '<div class="chat-bub">' + tag + e.text + imgs + "</div></div>" + refs;
  }).join("");
  bindRefControls(box, function () {}, null);
  bindImgs(box);
  box.scrollTop = box.scrollHeight;
}
function renderNlComposer() {
  var sel = $("nlPicker"); if (!sel) return;
  var p = scnProj(), pick = pickProj(null);
  sel.innerHTML = pickOptHtml(pick, '<option value="">— 选择 地点 / 线索 / NPC —</option>');
  if (!sel.__bound) { sel.onchange = function () { var v = sel.value; if (!v) return; var a = v.split(":"); app.nlAddRef(a[0], a[1]); }; sel.__bound = 1; }
  var spk = $("nlSpeaker");
  if (spk) {
    var keep = spk.value, npcs = pick.n.slice();
    var o = '<option value="">— 无（不冠名）—</option>';
    npcs.sort(function (a, b) { return (b.pub ? 1 : 0) - (a.pub ? 1 : 0); });
    npcs.forEach(function (n) { o += '<option value="' + n.id + '">' + esc(n.name || "（无名 NPC）") + npcHtag(n) + (n.pub ? "" : " ·未公开") + "</option>"; });
    spk.innerHTML = o;
    spk.value = keep && pick.n.some(function (n) { return n.id === keep; }) ? keep : "";
  }
  var ta = $("nlText");
  if (ta && !ta.__bound) { ta.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); app.sendTalk(); } }); ta.__bound = 1; }
  var box = $("nlRefs");
  if (box) {
    box.innerHTML = NLREFS.length
      ? '<span class="dim">已挂索引：</span>' + NLREFS.map(function (r, i) {
          var info = refInfo(r, p);
          var isPriv = isKpSide() && r.pub === false;
          var waitTarget = isKpSide() && !isPriv && !kpRefTargetStatus(r.t, r.id).isPub;
          return '<span class="refpair"><span class="chip' + (isPriv ? " ref-priv" : (info.ok ? "" : " on")) + '" style="cursor:pointer" data-jump="scn|' + r.t + "|" + r.id + '">' + (isPriv ? "🔒 " : "") + esc(info.kind + "：" + info.label + (waitTarget ? " ·待目标公开" : "")) + (info.ok ? "" : "（已失效）") + "</span>" +
            (isKpSide() ? '<button class="sm ghost" data-nltog="' + i + '" title="' + (isPriv ? '改为公开给PL' : '改为仅KP可见') + '" style="padding:2px 6px">' + (isPriv ? "👁" : "🔒") + "</button>" : "") +
            '<button class="sm ghost" data-nldel="' + i + '" title="移除" style="padding:2px 7px">×</button></span>';
        }).join("")
      : '<span class="dim">（还没挂索引）</span>';
    box.querySelectorAll("[data-jump]").forEach(function (c) { c.onclick = function () { var a = c.getAttribute("data-jump").split("|"); app.jmp(a[0], a[1], a[2]); }; });
    box.querySelectorAll("[data-nltog]").forEach(function (b) { b.onclick = function () { app.nlToggleRef(parseInt(b.getAttribute("data-nltog"), 10)); }; });
    box.querySelectorAll("[data-nldel]").forEach(function (b) { b.onclick = function () { app.nlDelRef(parseInt(b.getAttribute("data-nldel"), 10)); }; });
  }
  var nli = $("nlImgFile");
  if (nli && !nli.__bound) { nli.__bound = 1; nli.onchange = function (ev) { app.nlAddImg(ev); }; }
  var nib = $("nlImgs");
  if (nib) {
    nib.style.display = NLIMGS.length ? "flex" : "none";
    nib.innerHTML = NLIMGS.map(function (m, i) {
      return '<span class="imgcell" data-imgview="' + m.id + '" title="' + esc(m.name || "图片") + " · " + (m.w || "?") + "×" + (m.h || "?") + " · " + (m.kb || "?") + 'KB · 发送前可点开看大图">' +
        '<img data-imgsrc="' + m.id + '" alt="">' +
        '<button class="sm danger imgdel" data-nlimgdel="' + i + '" title="移除这张图">×</button></span>';
    }).join("");
    nib.querySelectorAll("[data-nlimgdel]").forEach(function (b) {
      b.onclick = function (ev) { if (ev) { ev.stopPropagation(); ev.preventDefault(); } app.nlDelImg(parseInt(b.getAttribute("data-nlimgdel"), 10)); };
    });
    bindImgs(nib);
  }
  talkThread();
}
app.nlAddRef = function (t, id) {
  var sel = $("nlPicker"); if (sel) sel.value = "";
  if (NLREFS.some(function (r) { return r.t === t && r.id === id; })) {
    flashChip("本条对话已挂接该引用");
    return;
  }
  if (isKpSide()) {
    var locInMsg = t === "n" ? (NLREFS.filter(function (r) { return r.t === "l"; })[0] || {}).id : null;
    kpConfirmAddRef({ sourceLabel: "本条跑团对话", ctxLocId: locInMsg || null, t: t, id: id }, function (isPublic, info, published, keptPriv) {
      if (!NLREFS.some(function (r) { return r.t === t && r.id === id; })) NLREFS.push({ t: t, id: id, pub: !!isPublic });
      renderNlComposer();
      if (!isPublic) flashChip("🔒 已挂接引用到当前对话（暂不公开，仅 KP 可见）");
      else if (published && published.length) flashChip("👁 已挂接公开引用，并顺带公开 " + published.length + " 项关联内容给 PL");
      else if (keptPriv && keptPriv.length) flashChip("👁 已挂接公开引用（关联目标保持暂不公开，待手动公开后生效）");
      else flashChip("👁 已挂接引用到当前对话（对 PL 可见）");
    });
    return;
  }
  NLREFS.push({ t: t, id: id, pub: true });
  renderNlComposer();
};
app.nlToggleRef = function (i) {
  if (!isKpSide() || !NLREFS[i]) return;
  var r = NLREFS[i];
  if (r.pub !== false) {
    r.pub = false;
    renderNlComposer();
    flashChip("🔒 该对话引用已设为仅 KP 可见");
    return;
  }
  var locInMsg = r.t === "n" ? (NLREFS.filter(function (x) { return x.t === "l"; })[0] || {}).id : null;
  kpConfirmPublishExistingRef({ ctxLocId: locInMsg || null, t: r.t, id: r.id }, function (published, keptPriv) {
    if (!NLREFS[i]) return;
    NLREFS[i].pub = true;
    renderNlComposer();
    if (published && published.length) flashChip("👁 已公开该对话引用，并顺带公开 " + published.length + " 项关联内容给 PL");
    else if (keptPriv && keptPriv.length) flashChip("👁 已设为公开引用（关联目标保持暂不公开）");
    else flashChip("👁 该对话引用已公开给 PL");
  });
};
app.nlDelRef = function (i) { NLREFS.splice(i, 1); renderNlComposer(); };
app.nlClear = function () { NLREFS = []; NLIMGS.slice().forEach(function (m) { imgDrop(m.id); }); NLIMGS = []; var ta = $("nlText"); if (ta) ta.value = ""; renderNlComposer(); };
/* ---------- 跑团对话里的快捷检定：懒得找按钮就直接敲 ----------
   行首一个「.」或「。」＋动词（不分大小写）：
     .r [表达式]              纯掷骰，省略表达式按 1d100
     .ra 侦查                 检定；.rb / .rp = 奖励骰 / 惩罚骰；.rc 与 .ra 同义
     .ra 50 开门 [备注]        显式目标值 + 任意说法（卡上没有这条也能掷）
     .sc [成功扣] [失败扣]     理智检定，写「.sc 1/1d6」「.sc 1 1d6」「.sc 1d6」（只给失败扣）都行
   「项」在玩家端查自己那张卡（上阵优先：理智/幸运/灵感/知识/任意属性/技能表任意一行），
   KP 端查「掷骰·检定」页里选中的那个 NPC 预填的检定——和点按钮掷的是同一套候选、同一个核心函数，出目格式完全一致。
   指令文本本身不进对话，掷出来的那一条照常进共享记录。 */
var CMD_BP = { ra: "normal", rc: "normal", rb: "bonus", rb2: "bonus2", rp: "penalty", rp2: "penalty2" };
var CMD_OTHER = { r: 1, rh: 1, sc: 1, ti: 1, li: 1, en: 1, st: 1, coc: 1 };
function parseCmd(text) {
  var m = /^[.。]\s*([a-zA-Z]{1,3}[2]?)(?![a-zA-Z0-9])([\s\S]*)$/.exec(String(text || "").trim());
  if (!m) return null;
  var v = m[1].toLowerCase();
  if (!CMD_BP[v] && !CMD_OTHER[v]) return null;
  return { verb: v, rest: String(m[2] || "").trim() };
}
function optTokens(o) {
  return String((o.alias ? o.alias + " " : "") + (o.v || "")).toLowerCase()
    .replace(/[()（）\/、,，]+/g, " ").split(/\s+/).filter(Boolean);
}
/* 整词相等优先，其次前缀；命中多条不猜，把候选报回去请说具体一点 */
function pickOptByWord(opts, word) {
  var q = String(word || "").toLowerCase().replace(/\s+/g, "");
  var eq = [], pre = [];
  opts.forEach(function (o) {
    var ts = optTokens(o);
    if (ts.indexOf(q) >= 0 || ts.join("") === q) eq.push(o);
    else if (ts.some(function (t) { return t.indexOf(q) === 0; })) pre.push(o);
  });
  if (eq.length === 1) return { opt: eq[0] };
  if (eq.length) return { many: eq };
  if (pre.length === 1) return { opt: pre[0] };
  if (pre.length) return { many: pre };
  return {};
}
/* 从第一个词起逐步加长来凑一个技能名（中文技能名后面常跟着英文括注，会被空格切开） */
function cmdFindMatch(opts, tokens) {
  for (var i = 1; i <= tokens.length; i++) {
    var r = pickOptByWord(opts, tokens.slice(0, i).join(" "));
    if (r.opt) return { opt: r.opt, note: tokens.slice(i).join(" ") };
    if (r.many) return { many: r.many, word: tokens.slice(0, i).join(" ") };
  }
  return {};
}
function cmdSubjects() {
  if (isKpSide()) {
    var n = dcCheckNpc();
    return { kp: true, npc: n, opts: n ? npcChecks(n).map(function (c) { return { k: "npck:" + c.id, v: npcCheckLabel(c), num: npcCheckVal(c) }; }) : [] };
  }
  var inv = plMainInv();
  return { kp: false, inv: inv, opts: checkOptsFor(inv) };
}
function runCmd(cmd) {
  var tk = String(cmd.rest || "").trim().split(/\s+/).filter(Boolean);
  if (cmd.verb === "r") {
    var expr = tk.join(" ") || "1d100";
    var rr = rollExpr(expr);
    if (!rr.detail) return "没看懂这个骰子表达式：「" + expr + "」，可写 3d6+2、d100、5";
    var who = cmdSubjects().inv;
    logAdd("dice", "掷 " + esc(expr) + " = " + rr.total + "  (" + esc(rr.detail) + ")", null, null, who && who.name);
    if (window.COC_AUDIO && !window.COC_AUDIO.muted) window.COC_AUDIO.playBuiltin("dice");
    save(); renderPool(); publishNow();
    return null;
  }
  if (cmd.verb === "rh") {
    var hexpr = tk.join(" ") || "1d100";
    var hr = rollExpr(hexpr);
    if (!hr.detail) return "没看懂暗骰表达式：「" + hexpr + "」，可写 .rh 1d100 或 .rh 1d6";
    var hwho = cmdSubjects().inv;
    var he = logAdd("dice", "🔒 [暗骰] 掷 " + esc(hexpr) + " = " + hr.total + "  (" + esc(hr.detail) + ")", null, null, hwho && hwho.name);
    if (isKpSide()) { he.priv = 1; } else { he.to = "__kp"; }
    save(); renderPool(); publishNow();
    flashChip("暗骰已掷：" + hr.total + "（仅" + (isKpSide() ? "KP" : "你与 KP") + "可见）");
    return null;
  }
  if (cmd.verb === "ti" || cmd.verb === "li") {
    var mad = R.rollMadness(cmd.verb === "li" ? "summary" : "realtime");
    var mwho = cmdSubjects().inv;
    var mtxt = (mwho ? invLabel(mwho) + " " : "") + (mad.kind === "summary" ? "总结疯狂" : "即时疯狂") +
      " [1d10=" + mad.roll + "] " + mad.name + "（持续 " + mad.duration + " " + mad.durationUnit + "）：" + mad.desc +
      (mad.extra ? " " + mad.extra : "");
    logAdd("san", mtxt, null, null, mwho && mwho.name);
    save(); renderPool(); publishNow();
    return null;
  }
  if (cmd.verb === "coc") {
    var gen = R.rollCoc7eAttributes();
    var a = gen.attributes;
    var ctxt = "🎲 7e 随机车卡：力量" + a.str + " 体质" + a.con + " 体型" + a.siz + " 敏捷" + a.dex + " 外貌" + a.app +
      " 智力" + a.int + " 意志" + a.pow + " 教育" + a.edu + " 幸运" + a.luck + "（不含运 " + gen.sumNoLuck + " / 含运 " + gen.sumWithLuck + "）";
    logAdd("dice", ctxt);
    save(); renderPool(); publishNow();
    return null;
  }
  if (cmd.verb === "st") {
    var stInv = cmdSubjects().inv || activeInv();
    if (!stInv) return "当前没有可查看的调查员";
    var dv = derived(stInv);
    var stMsg = invPlain(stInv) + "｜HP " + stInv.hp.cur + "/" + dv.hpMax + " · MP " + stInv.mp.cur + "/" + dv.mpMax +
      " · SAN " + stInv.san.cur + "（今日掉" + (+stInv.sanDayLoss || 0) + "） · 幸运 " + stInv.luck.cur + "/" + dv.luckMax +
      "\nSTR " + stInv.attributes.str + " CON " + stInv.attributes.con + " SIZ " + stInv.attributes.siz +
      " DEX " + stInv.attributes.dex + " APP " + stInv.attributes.app + " INT " + stInv.attributes.int +
      " POW " + stInv.attributes.pow + " EDU " + stInv.attributes.edu + " · DB " + dv.db + " · 体格 " + dv.build + " · MOV " + stInv.mov;
    ui.tell(stMsg, { title: "角色属性快照", icon: "📋" });
    return null;
  }
  if (cmd.verb === "en") {
    var enInv = isKpSide() ? activeInv() : plMainInv();
    if (!enInv) return "先选择一个调查员再做成长检定";
    if (!tk.length) { app.openGrowthModal(); return null; }
    var enOpts = Object.keys(enInv.skills || {}).map(function (k) { return { k: "skill:" + k, v: k, num: enInv.skills[k] }; });
    var ef = cmdFindMatch(enOpts, tk);
    if (ef.many) return "「" + ef.word + "」匹配到多条技能：" + ef.many.slice(0, 4).map(function (x) { return x.v; }).join(" / ");
    if (!ef.opt) return "卡上没有找到技能「" + tk.join(" ") + "」";
    var gr = R.rollSkillGrowth(ef.opt.num);
    if (gr.improved) enInv.skills[ef.opt.v] = gr.after;
    if (enInv.growth) delete enInv.growth[ef.opt.v];
    logAdd("dice", invLabel(enInv) + " 成长检定 " + esc(ef.opt.v) + " 掷 " + gr.check + "/" + gr.before +
      (gr.improved ? (" → 成功！+" + gr.gain + "（" + gr.before + " → " + gr.after + "）") : " → 未成长"), null, null, enInv.name);
    save(); renderAll(); publishNow();
    return null;
  }
  if (cmd.verb === "sc" && isKpSide()) return "理智检定在玩家端掷：KP 要落 SAN 去「SAN · 状态」页";
  var s = cmdSubjects();
  if (s.kp && !s.npc) return "先在「掷骰·检定」页选一个 NPC：KP 只鉴定 NPC";
  if (!s.kp && !s.inv) return "先建卡并提交本团上阵，再到对话里掷检定";
  if (cmd.verb === "sc") {
    var ss, sf, used;
    if (tk.length && tk[0].indexOf("/") >= 0) { var p = tk[0].split("/"); ss = p[0]; sf = p[1]; used = 1; }
    else if (tk.length >= 2) { ss = tk[0]; sf = tk[1]; used = 2; }
    else if (tk.length === 1) { ss = "1"; sf = tk[0]; used = 1; }
    else { ss = ($("dcSanSucc") || {}).value; sf = ($("dcSanFail") || {}).value; used = 0; }
    if (!rollExpr(String(ss || "")).detail || !rollExpr(String(sf || "")).detail) return "理智扣值看不明白：写成「.sc 1/1d6」或「.sc 1 1d6」";
    if (!(+s.inv.san.cur)) return invPlain(s.inv) + " 的理智已经是 0，掷不了理智检定";
    var res2 = rollCheck({ inv: s.inv, base: s.inv.san.cur, label: "SAN 理智", san: true, sanSucc: ss, sanFail: sf, desc: tk.slice(used).join(" ") });
    return res2 ? null : "理智检定没掷出来：理智目标值为空";
  }
  var rest = tk.slice(), base = 0;
  if (/^\d{1,3}$/.test(rest[0] || "")) base = +rest.shift();
  var opt = null, note = "", word = rest.join(" ");
  if (rest.length) {
    var f = cmdFindMatch(s.opts, rest);
    if (f.opt) { opt = f.opt; note = f.note; }
    else if (f.many) return "「" + f.word + "」匹配到好几条：" + f.many.slice(0, 4).map(function (x) { return x.v; }).join(" / ") + "，说具体一点";
    else if (!base) return (s.kp ? "这个 NPC 没预填「" + word + "」：要临时定难度就写「." + cmd.verb + " 数值 " + word + "」"
      : "卡上没有「" + word + "」这一项：也可以写「." + cmd.verb + " 数值 " + word + "」临时定难度");
    else { word = rest[0]; note = rest.slice(1).join(" "); }
  } else if (!base) return "要检定什么？如「.ra 侦查」「.sc 1/1d6」「.r 3d6+2」";
  var res = rollCheck({
    inv: s.inv, npc: s.npc,
    base: base || (opt ? opt.num : 0),
    label: opt ? opt.v : word,
    skillKey: (opt && opt.k && opt.k.indexOf("skill:") === 0) ? opt.k.slice(6) : "",
    desc: note, bp: CMD_BP[cmd.verb],
    san: !!(opt && opt.k === "__san"),
    sanSucc: ($("dcSanSucc") || {}).value, sanFail: ($("dcSanFail") || {}).value
  });
  if (!res) return (word || "这一项") + " 没有可用目标值：写成「." + cmd.verb + " 数值 " + (word || "说法") + "」";
  return null;
}
app.sendTalk = function () {
  if (!canAct()) { obBlock(); return; }
  var ta = $("nlText"); var text = ta ? ta.value : "";
  var hasText = !!(text && text.trim());
  if (!hasText && !NLIMGS.length) { flashChip("先写点内容或挂张图片", true); return; }
  /* 行首是快捷指令：只掷骰，指令文本不进对话；掷失败就留着原文，改一改再发 */
  var cmd = hasText ? parseCmd(text) : null;
  if (cmd) {
    if (NLIMGS.length || NLREFS.length) { flashChip("快捷检定只掷骰：先把挂上的图片和索引点 × 取消", true); return; }
    var tip = runCmd(cmd);
    if (typeof tip === "string") { flashChip(tip, true); return; }
    if (ta) ta.value = "";
    save(); renderAll();
    if (NET.online) {
      if (NET.role === "kp") { NET.dirty = true; NET.lastKpSig = kpSig(); publishSnapshot(); }
      else { NET.lastPlSig = plSig(); publishPl(); }
    }
    flashChip("已执行指令 · 结果进了跑团记录");
    return;
  }
  /* KP 选了“发言 NPC”：内容最前面固定挂上 NPC 名字，发言人署名仍是 KP；选“无”则什么都不加 */
  var spkSel = $("nlSpeaker"); var npcId = spkSel ? spkSel.value : "";
  var whSel = $("nlWhisper"); var whTo = whSel ? whSel.value : "";
  var whLabel = (whSel && whTo && whSel.selectedIndex >= 0) ? whSel.options[whSel.selectedIndex].textContent : "";
  var asKp = NET.online ? (NET.role === "kp") : (MODE === "kp");
  var npc = asKp && hasText && npcId ? findIn((state.scenario || {}).npcs || [], npcId) : null;
  var pre = (whTo ? '<span class="whisper-tag">🔒 密语 → ' + esc(whLabel) + '</span>' : '') +
    (npc && npc.name ? ('<span class="spkn">' + esc(npcPlain(npc)) + "：</span>") : "");
  var entry = logAdd("note", pre + esc(hasText ? text.trim() : ""), NLREFS.slice(), NLIMGS.slice());
  if (whTo) { entry.to = whTo; entry.toName = whLabel; }
  var sentImgs = NLIMGS.map(function (m) { return m.id; });
  NLREFS = []; NLIMGS = []; if (ta) ta.value = "";
  save(); renderAll();
  if (NET.online) {
    if (NET.role === "kp") { NET.dirty = true; NET.lastKpSig = kpSig(); publishSnapshot(); }
    else { NET.lastPlSig = plSig(); publishPl(); }
    serveImgs(sentImgs);
  }
  flashChip(whTo ? ("已发密语给 " + whLabel) : "已发送 · 已计入跑团记录");
};
/* ---- KP 预备话语（备团台词）: 每个地点/线索/NPC 各存多条，仅 KP 可见；跑团时逐条一键“发出”进共享记录，自动挂本条所属实体的索引跳转 ---- */
var LINE_ARR = { loc: "locations", clue: "clues", npc: "npcs" };
var LINE_REF = { loc: "l", clue: "c", npc: "n" };

function linesHtml(ownerId, lines, kind) {
  lines = lines || [];
  var rows = lines.length ? lines.map(function (ln) {
    return '<div class="ln-row">' +
      '<textarea class="ln-text" data-lnid="' + ln.id + '" data-owner="' + ownerId + '" data-kind="' + kind + '" placeholder="备团时写好一句 KP 要说的话…（发出后才进入共享记录）">' + esc(ln.text || "") + '</textarea>' +
      '<button class="sm ghost ln-send" data-lnid="' + ln.id + '" data-owner="' + ownerId + '" data-kind="' + kind + '" title="发出：写进日志并广播给 PL">发出</button>' +
      '<button class="sm danger ln-del" data-lnid="' + ln.id + '" data-owner="' + ownerId + '" data-kind="' + kind + '" title="删除这条">×</button>' +
    '</div>';
  }).join("") : '<div class="dim" style="padding:2px 0 6px">还没有预备话语，点下面“+ 加一条”。</div>';
  return '<div class="lines-wrap">' +
    '<div class="lines-hd">🗣 预备话语 <span class="dim">（仅本条被“发出”的文字才会进入共享记录，其余留在本机不外泄）</span></div>' +
    rows +
    '<button class="sm ghost ln-add" data-owner="' + ownerId + '" data-kind="' + kind + '">+ 加一条话语</button>' +
  '</div>';
}

function bindLines(host) {
  if (!host) return;
  host.querySelectorAll(".ln-add").forEach(function (b) { b.onclick = function () { app.addLine(b.getAttribute("data-kind"), b.getAttribute("data-owner")); }; });
  host.querySelectorAll(".ln-del").forEach(function (b) { b.onclick = function () { app.delLine(b.getAttribute("data-kind"), b.getAttribute("data-owner"), b.getAttribute("data-lnid")); }; });
  host.querySelectorAll(".ln-send").forEach(function (b) { b.onclick = function () { app.sendLine(b.getAttribute("data-kind"), b.getAttribute("data-owner"), b.getAttribute("data-lnid")); }; });
  host.querySelectorAll(".ln-text").forEach(function (el) { el.onchange = function () { app.updLine(el.getAttribute("data-kind"), el.getAttribute("data-owner"), el.getAttribute("data-lnid"), el.value); }; });
}

function renderScenarioLists() {
  try { renderLocations(); } catch (e) {}
  try { renderClues(); } catch (e) {}
  try { renderNpcs(); } catch (e) {}
}

app.addLine = function (kind, ownerId) {
  var arr = (state.scenario || {})[LINE_ARR[kind]]; if (!arr) return;
  var e = findIn(arr, ownerId); if (!e) return;
  e.lines = e.lines || []; e.lines.push({ id: uid(), text: "" });
  save(); renderScenarioLists();
};
app.updLine = function (kind, ownerId, lineId, text) {
  var arr = (state.scenario || {})[LINE_ARR[kind]]; if (!arr) return;
  var e = findIn(arr, ownerId); if (!e || !e.lines) return;
  var ln = findIn(e.lines, lineId); if (!ln) return;
  ln.text = text; save();
};
app.delLine = function (kind, ownerId, lineId) {
  var arr = (state.scenario || {})[LINE_ARR[kind]]; if (!arr) return;
  var e = findIn(arr, ownerId); if (!e || !e.lines) return;
  e.lines = e.lines.filter(function (x) { return x.id !== lineId; });
  save(); renderScenarioLists();
};
app.sendLine = function (kind, ownerId, lineId) {
  var arr = (state.scenario || {})[LINE_ARR[kind]]; if (!arr) return;
  var e = findIn(arr, ownerId); if (!e) return;
  var ln = (e.lines || []).filter(function (x) { return x.id === lineId; })[0]; if (!ln) return;
  var txt = (ln.text || "").trim();
  if (!txt) { flashChip("这条话语还是空的", true); return; }
  /* NPC 的备团台词发出时同样冠名，和跑团对话里选“发言 NPC”一致 */
  var pre = kind === "npc" && e.name ? ('<span class="spkn">' + esc(e.name + npcHrole(e)) + "：</span>") : "";
  logAdd("note", pre + esc(txt), [{ t: LINE_REF[kind], id: ownerId }]);
  save(); renderAll();
  flashChip("已发出（会广播给 PL）");
};
/* 顶栏与标签栏会随窗口宽度换行，吸顶高度和悬浮面板的起始位置都跟着实测值走，窄屏时不互相压住 */
function syncSticky(){
  var hd=document.querySelector("header.top"), tb=document.querySelector(".tabs"), r=document.documentElement.style;
  if(hd){ var h=Math.round(hd.getBoundingClientRect().height); if(h) r.setProperty("--hdrH", h+"px"); }
  if(tb){ var t=Math.round(tb.getBoundingClientRect().height); if(t) r.setProperty("--tabsH", t+"px"); }
}
/* ---------- 战斗 · 先攻与轮次 ----------
   KP 那一份（state.combat）是唯一的权威；玩家端拿到的是 redactView 里的公开视图（state.combatPub），
   只有顺序、名字、谁动过手、倒没倒——NPC 的血量、敏捷、护甲、伤害骰一律不下发。 */
function cuSeqNo(){ var c = combat(); c.seq = (+c.seq || 0) + 1; return c.seq; }
/* 中途入列按敏捷往前插，直到遇到敏捷不低于他的人为止；前面已经排好的（含 KP 手动挪过的）不跟着重排 */
function cuPlace(u){
  var c = combat(), i = c.units.indexOf(u);
  while (i > 0 && (+c.units[i-1].dex || 0) < (+u.dex || 0)) { c.units[i] = c.units[i-1]; c.units[--i] = u; }
}
function cuDup(invId, npcId, idx){
  return combat().units.filter(function (u) { return u.k === "inv" ? u.ref === invId : (u.ref === npcId && u.idx === idx); })[0] || null;
}
function cuAddInvU(inv){
  if (!inv) return null;
  var ex = cuDup(inv.id, null, 0); if (ex) return ex;
  var a = inv.attributes || {};
  var u = { u: uid(), k: "inv", ref: inv.id, idx: 0, name: inv.name || "（无名）", side: "pc",
    dex: +a.dex || 0, siz: +a.siz || 0, hp: +(inv.hp && inv.hp.cur) || 0, hpMax: derived(inv).hpMax,
    armor: 0, dmg: "1d6", done: false, down: false, owner: inv.owner || null, seq: cuSeqNo() };
  combat().units.push(u); if (combat().on) cuPlace(u); return u;
}
/* 路人 NPC 一次进 N 个：数值共用卡上那份，血量各算各的（#1、#2、#3 逐个倒） */
function cuAddNpcU(n, qty){
  if (!n) return 0;
  var ct = npcCt(n), c = combat(), base = 0, added = 0;
  c.units.forEach(function (u) { if (u.k === "npc" && u.ref === n.id) base = Math.max(base, +u.idx || 0); });
  var want = ct.mob ? Math.max(1, Math.min(50, parseInt(qty, 10) || ct.mobCount || 1)) : 1;
  if (!ct.mob && cuDup(null, n.id, 0)) return 0;
  var keep = (!ct.mob && n.ct && +n.ct.hp > 0) ? Math.min(+n.ct.hp, ct.hpMax) : null;
  for (var i = 1; i <= want; i++) {
    var nu = { u: uid(), k: "npc", ref: n.id, idx: ct.mob ? (base + i) : 0, name: n.name || "（无名）", side: "npc",
      dex: ct.dex, siz: 0, hp: keep != null ? keep : ct.hpMax, hpMax: ct.hpMax, armor: ct.armor, dmg: ct.dmg,
      done: false, down: false, seq: cuSeqNo() };
    c.units.push(nu); if (c.on) cuPlace(nu);
    added++;
  }
  return added;
}
function cuRefreshNames(){
  combat().units.forEach(function (u) {
    if (u.k === "inv") { var i = findInv(u.ref); if (i) { u.name = i.name || u.name; u.dex = +((i.attributes || {}).dex) || 0; u.siz = +((i.attributes || {}).siz) || 0; } }
    else { var n = findIn(state.scenario.npcs, u.ref); if (n) { u.name = n.name || u.name; } }
  });
}
function cuActive(units){
  units = units || combat().units;
  for (var i = 0; i < units.length; i++) { if (!units[i].done && !cuIsDown(units[i])) return units[i].u; }
  return null;
}
function cuBar(cur, mx){ var pct = mx > 0 ? clamp((+cur || 0) / mx * 100, 0, 100) : 0; return '<div class="bar hpbar"><i style="width:' + pct + '%"></i></div>'; }
function cuHp(u){ var inv = invOfUnit(u); return inv ? { cur: +(inv.hp && inv.hp.cur) || 0, max: derived(inv).hpMax } : { cur: +u.hp || 0, max: +u.hpMax || 0 }; }
function cuAfterHit(u){ if (u.k === "npc" && !u.idx) { var n = findIn(state.scenario.npcs, u.ref); if (n) { n.ct = n.ct || {}; n.ct.hp = +u.hp || 0; } } }
/* 一次伤害落进战斗序列：护甲先减、不会减成负数；调查员的血仍以卡上的 HP 为唯一真相 */
function cuDamage(u, raw){
  var armor = u.k === "inv" ? 0 : (+u.armor || 0);
  var d = Math.max(0, Math.round(+raw || 0) - armor);
  var inv = invOfUnit(u);
  if (inv) {
    var b = +inv.hp.cur || 0;
    var mw = derived(inv).majorWound;
    inv.hp.cur = clamp(b - d, 0, 999);
    if (d >= mw && inv.hp.cur > 0 && !inv.status.seriousWound) { inv.status.seriousWound = true; logShow(esc(inv.name) + " 遭受重伤（单次伤害 " + d + " ≥ 体力上限一半 " + mw + "）"); }
    u.down = inv.hp.cur <= 0;
    return { before: b, after: inv.hp.cur, d: d, armor: armor, down: u.down, who: "inv" };
  }
  var bb = +u.hp || 0;
  u.hp = Math.max(0, bb - d);
  u.down = u.hp <= 0;
  cuAfterHit(u);
  return { before: bb, after: +u.hp, d: d, armor: armor, down: u.down, who: "npc" };
}
var _prevCombatOn = false;
function renderCombat(){
  var host = $("cbSeq"), ctl = $("cbControl"), pool = $("cbPool");
  if (!host) return;
  var kp = isKpSide();
  if (kp) { cuRefreshNames(); }
  var view = cview(), units = view.units || [];
  var on = !!view.on, round = +view.round || 0, activeUid = cuActive(units);
  var cf = $("combatFold"), cfTag = $("combatFoldTag");
  if (cf) {
    cf.classList.toggle("combat-active", on);
    if (on && !_prevCombatOn) cf.open = true;
  }
  _prevCombatOn = on;
  if (cfTag) {
    cfTag.textContent = on ? ("⚔ 第 " + (round || 1) + " 轮 · " + units.length + " 人参战") : (units.length ? ("已备战 " + units.length + " 人") : "非战斗 · 点开进入");
  }
  var me = null;
  if (!kp) { var ml = myOwnInvList(); me = ml.filter(function (i) { return i.onstage; })[0] || ml[0] || null; }

  if (ctl) {
    if (kp) {
      ctl.innerHTML = '<button class="sm" data-cb="start">' + (on ? "↻ 重掷先攻" : "▶ 开始战斗") + '</button>' +
        '<button class="sm ghost" data-cb="next">下一轮 ▸</button>' +
        '<button class="sm danger ghost" data-cb="end">■ 结束战斗</button>' +
        '<button class="sm ghost" data-cb="clear">清空名单</button>' +
        '<div class="spacer"></div><span class="chip' + (on ? " on" : "") + '">' + (on ? "🎬 第 " + (round || 1) + " 轮 · " + units.length + " 人参战" : "🛠 未开战 · 名单 " + units.length + " 人") + '</span>';
    } else if (!canAct()) {
      /* 观察者只看这一轮打到哪儿：加入战斗与已行动都是要动手的活，不在这一端 */
      ctl.innerHTML = '<div class="spacer"></div><span class="chip' + (on ? " on" : "") + '">' + (on ? "🎬 第 " + (round || 1) + " 轮 · " + units.length + " 人参战" : "🛠 还没开战") + '</span>';
    } else {
      var inIt = !!(me && units.some(function (u) { return u.k === "inv" && u.ref === me.id; }));
      var mine = units.filter(function (u) { return me && u.k === "inv" && u.ref === me.id; })[0];
      ctl.innerHTML = '<button class="sm' + (inIt ? " danger" : " onstage") + '" data-cb="join">' + (inIt ? "↩ 退出战斗" : "⚔ 加入战斗") + '</button>' +
        (inIt && mine ? '<button class="sm ghost" data-cb="done" data-u="' + mine.u + '">' + (mine.done ? "↺ 我还没行动" : "✔ 我已行动") + '</button>' : "") +
        '<div class="spacer"></div><span class="chip' + (on ? " on" : "") + '">' + (on ? "🎬 第 " + (round || 1) + " 轮" : "🛠 还没开战") + '</span>';
    }
  }

  if (!units.length) {
    host.innerHTML = '<div class="empty">' + (kp
      ? "战斗名单是空的：在下面「参战名单」里勾选已公开的 NPC，或让调查员自己点「⚔ 加入战斗」，人齐了再点「▶ 开始战斗」。"
      : (canAct()
          ? "还没有人加入战斗。你这一侧点上方「⚔ 加入战斗」就会进 KP 的先攻表（约 1.5 秒后落地）。"
          : "还没有人进战斗序列。旁观这一端只跟着看：谁加入、谁行动、血扣多少都由守密人那一侧落。")) + '</div>';
  } else {
    host.innerHTML = units.map(function (u, i) {
      var hp = cuHp(u), down = cuIsDown(u), isAct = u.u === activeUid;
      var nm = (u.k === "npc") ? esc(cuNameOf(u)) : (u.k === "inv" ? invLabel(findInv(u.ref)) : esc(u.name));
      var tags = [];
      if (down) tags.push('<span class="tag cb-tag" style="color:var(--danger)">倒地</span>');
      else if (u.done) tags.push('<span class="tag cb-tag">已行动</span>');
      if (isAct && !down) tags.push('<span class="tag cb-tag" style="color:var(--gold2)">当前</span>');
      if (u.side === "npc") tags.push('<span class="tag cb-tag dim">NPC</span>');
      /* 玩家看不到 NPC 的血量、敏捷和护甲，只看得到他还在不在打 */
      var showNum = kp || u.k === "inv";
      var num = showNum ? '<span class="dim cb-tag">敏 ' + (+u.dex || 0) + '</span>' +
        '<div class="cb-hp"><span class="dim">HP ' + hp.cur + " / " + hp.max + (kp && +u.armor ? "（护甲 " + u.armor + "）" : "") + '</span>' + cuBar(hp.cur, hp.max) + '</div>'
        : '<span class="dim cb-tag">🔒 血量只有 KP 看得见</span>';
      var btns = kp
        ? '<button class="sm ghost" data-cb="done" data-u="' + u.u + '">' + (u.done ? "↺ 还没行动" : "✔ 已行动") + '</button>' +
          '<button class="sm ghost" data-cb="up" data-u="' + u.u + '" title="往上挪一位">↑</button>' +
          '<button class="sm ghost" data-cb="dn" data-u="' + u.u + '" title="往下挪一位">↓</button>' +
          '<button class="sm danger ghost" data-cb="out" data-u="' + u.u + '" title="移出战斗序列">×</button>'
        : (me && u.k === "inv" && u.ref === me.id ? '<button class="sm ghost" data-cb="done" data-u="' + u.u + '">' + (u.done ? "↺ 还没行动" : "✔ 我已行动") + '</button>' : "");
      return '<div class="cb-row ' + (u.side === "pc" ? "pc" : "npc") + (isAct ? " act" : "") + (u.done ? " done" : "") + (down ? " down" : "") + '">' +
        '<span class="cb-no">' + (i + 1) + '</span><span class="cb-nm">' + nm + '</span>' + tags.join("") + num +
        '<div class="spacer" style="flex:1"></div>' + btns + '</div>';
    }).join("");
  }

  if (pool && kp) {
    var pubOf = {}; pickProj(null).n.forEach(function (x) { pubOf[x.id] = x.pub; });
    var npcs = (scnProj().npcs || []).filter(function (n) { return pubOf[n.id]; });
    var inList = {}; units.forEach(function (u) { if (u.k === "npc") inList[u.ref] = (inList[u.ref] || 0) + 1; });
      var pcHtml = roster().length ? roster().map(function (i) {
        var has = units.some(function (u) { return u.k === "inv" && u.ref === i.id; });
        return '<div class="cb-pool"><b>' + invLabel(i) + '</b><span class="dim">敏 ' + (+((i.attributes || {}).dex) || 0) + ' · HP ' + ((i.hp && i.hp.cur) || 0) + "/" + derived(i).hpMax + '</span>' +
          '<div class="spacer" style="flex:1"></div>' + (has ? '<span class="dim">已在序列</span>' : '<button class="sm ghost" data-cb="cinv" data-id="' + i.id + '">⚔ 拉入</button>') + '</div>';
      }).join("") : '<div class="dim" style="margin-bottom:8px">本团还没有调查员交上来。</div>';
      var npcHtml = npcs.length ? npcs.map(function (n) {
        var ct = npcCt(n), got = inList[n.id] || 0;
        return '<div class="cb-pool"><input type="checkbox" class="cb-pick" data-id="' + n.id + '"' + (got ? " checked" : "") + '>' +
          '<b>' + esc(n.name || "（无名）") + npcHtag(n) + '</b>' +
          '<span class="dim">' + (ct.mob ? "路人 · 人数 " + (ct.mobCount == null ? "不限" : ct.mobCount) : "普通") + ' · 敏 ' + ct.dex + ' · HP ' + ct.hpMax + ' · 护甲 ' + ct.armor + ' · 伤害 ' + esc(ct.dmg) + '</span>' +
          (got ? '<span class="dim">已入 ' + got + ' 个</span>' : "") +
          (ct.mob ? '<span class="dim">这次几个</span><input type="number" class="cb-qty" min="1" max="50" data-qty="' + n.id + '" value="' + (ct.mobCount == null ? 3 : ct.mobCount) + '">' : "") +
          (!ct.dex ? '<span class="tag cb-tag" style="color:var(--danger)">未填敏捷 → 垫底</span>' : "") + '</div>';
      }).join("") : '<div class="dim" style="margin-bottom:8px">还没有对玩家公开的 NPC。先在「剧本 · 线索 · NPC」里让他露面。</div>';
      pool.innerHTML = '<div class="hint" style="margin-top:0">勾选后点「＋ 加入所选」；路人 NPC 那行可以先填这一场有几个，一个个独立掉血。「⚔ 拉入」是你替调查员加人，玩家自己也能点「⚔ 加入战斗」。</div>' +
        '<h3 style="margin:10px 0 6px">已公开 NPC <span class="tag">' + npcs.length + ' 个</span></h3>' + npcHtml +
        '<button class="sm" data-cb="cpick">＋ 加入所选</button><button class="sm ghost" data-cb="cnpc">全部 NPC</button>' +
        '<h3 style="margin:14px 0 6px">本团调查员</h3>' + pcHtml;
  }
  var bind = function (root) { if (root) root.querySelectorAll("[data-cb]").forEach(function (b) { b.onclick = function () { cbAct(b.getAttribute("data-cb"), b.getAttribute("data-u"), b.getAttribute("data-id")); }; }); };
  bind(ctl); bind(host); bind(pool && kp ? pool : null);
}
function cbAct(a, uidv, id){
  var kp = isKpSide();
  if (!kp) {
    if (a === "join") return app.cbJoin();
    if (a === "done") return app.cbDone();
    return;
  }
  if (a === "start") return app.cbStart();
  if (a === "next") return app.cbNext();
  if (a === "end") return app.cbEnd();
  if (a === "clear") return app.cbClear();
  if (a === "out") return app.cbOut(uidv);
  if (a === "done") return app.cbToggleDone(uidv);
  if (a === "up") return app.cbMove(uidv, -1);
  if (a === "dn") return app.cbMove(uidv, 1);
  if (a === "cinv") return app.cbAddInv(id);
  if (a === "cpick") return app.cbPick();
  if (a === "cnpc") return app.cbPickAll();
}
function cbChanged(msg){ combat().units = combat().units.filter(function (u) { return u.k === "npc" ? findIn(state.scenario.npcs, u.ref) : (findInv(u.ref) || u.owner); });
  save(); renderCombat(); renderDmgTargets(true); publishNow(); if (msg) flashChip(msg); }
app.cbStart = function () {
  var c = combat();
  if (!c.units.length) { flashChip("名单是空的：先勾 NPC 或等玩家加入战斗", true); return; }
  cuSort(); c.on = true; c.round = 1; c.units.forEach(function (u) { u.done = false; });
  logShow("🛠 战斗开始（第 1 轮）：先攻按敏捷 " + c.units.map(function (u) { return cuNameOf(u); }).join(" → "));
  cbChanged("战斗开始：先攻 " + c.units.map(function (u) { return cuNameOf(u) + "(" + (+u.dex || 0) + ")"; }).join(" → "));
};
app.cbNext = function () {
  var c = combat();
  if (!c.on) { flashChip("还没开始战斗", true); return; }
  c.round = (+c.round || 1) + 1; c.units.forEach(function (u) { u.done = false; });
  logShow("🛠 第 " + c.round + " 轮开始");
  cbChanged("第 " + c.round + " 轮");
};
app.cbEnd = function () {
  var c = combat();
  c.on = false; c.round = 0;
  c.units.forEach(function (u) { u.done = false; if (u.k === "npc" && !u.idx) cuAfterHit(u); });
  logShow("🛠 战斗结束（无人需要补刀的话，名单先留着，下次直接点开始战斗）");
  cbChanged("战斗结束：名单保留，HP 也保留");
};
app.cbClear = function () {
  ui.ask("清空战斗名单？", { title: "清空名单", icon: "🗑", ok: "清空", danger: true,
    tip: "只清掉先攻表里的这些格子；调查员的卡、NPC 卡和它们各自的血量都不动。战斗进行中要清空请先点「结束战斗」。" }).then(function (yes) {
    if (!yes) return;
    var c = combat(); c.units = []; c.on = false; c.round = 0; save(); renderCombat(); renderDmgTargets(true); publishNow(); flashChip("战斗名单已清空");
  });
};
app.cbToggleDone = function (u) {
  var unit = cuBy(u); if (!unit) return;
  unit.done = !unit.done; cbChanged(unit.done ? cuNameOf(unit) + " 已行动" : cuNameOf(unit) + " 回到待行动");
};
app.cbOut = function (u) {
  var c = combat(), unit = cuBy(u); if (!unit) return;
  c.units = c.units.filter(function (x) { return x.u !== u; });
  if (unit.k === "npc" && !unit.idx) { var n = findIn(state.scenario.npcs, unit.ref); if (n) { n.ct = n.ct || {}; n.ct.hp = +unit.hp || 0; } }
  logShow("🛠 " + cuNameOf(unit) + " 离开战斗序列");
  cbChanged(cuNameOf(unit) + " 已移出战斗");
};
app.cbMove = function (u, d) {
  var c = combat(), i = c.units.findIndex(function (x) { return x.u === u; });
  if (i < 0) return; var j = i + d;
  if (j < 0 || j >= c.units.length) return;
  var t = c.units[i]; c.units[i] = c.units[j]; c.units[j] = t;
  /* 手动挪完把它钉在这个位置：seq 跟着改，重掷先攻前不会自己滑回去 */
  c.units.forEach(function (x, k) { x.seq = k + 1; });
  cbChanged("先攻顺序已手动调整");
};
app.cbAddInv = function (id) { var inv = findInv(id); if (!inv) return; if (!cuAddInvU(inv)) { flashChip("他已经在序列里了"); return; } logShow("🛠 " + invLabel(inv) + " 进入战斗"); cbChanged(inv.name + " 已加入战斗"); };
app.cbAddNpc = function (id) {
  var n = findIn(state.scenario.npcs, id); if (!n) return;
  var ct = npcCt(n), qty = ct.mob ? (ct.mobCount == null ? 3 : ct.mobCount) : 1;
  var host = document.querySelector('#cbPool [data-qty="' + id + '"]');
  if (host && host.value) qty = parseInt(host.value, 10) || qty;
  if (!cuAddNpcU(n, qty)) { flashChip("他已经在序列里了", true); return; }
  logShow("🛠 " + esc(n.name || "（无名）") + npcHtag(n) + (ct.mob ? " ×" + qty : "") + " 进入战斗");
  cbChanged((n.name || "（无名）") + npcHrole(n) + (ct.mob ? " ×" + qty : "") + " 已加入战斗");
};
app.cbPick = function () {
  var box = document.querySelectorAll("#cbPool .cb-pick:checked"), made = 0;
  [].forEach.call(box, function (b) {
    var n = findIn(state.scenario.npcs, b.getAttribute("data-id")); if (!n) return;
    var ct = npcCt(n), q = document.querySelector('#cbPool [data-qty="' + n.id + '"]');
    var qty = ct.mob ? (q ? (parseInt(q.value, 10) || ct.mobCount || 1) : (ct.mobCount || 1)) : 1;
    made += cuAddNpcU(n, qty) ? 1 : 0;
  });
  if (!made) { flashChip("没勾要加入的 NPC", true); return; }
  logShow("🛠 " + made + " 类 NPC 进入战斗序列");
  cbChanged("已加入 " + made + " 类 NPC");
};
app.cbPickAll = function () {
  document.querySelectorAll("#cbPool .cb-pick").forEach(function (b) { b.checked = true; });
  app.cbPick();
};
/* PL 侧：加入/退出只是发个请求，序列仍由 KP 那一份下发（保持全场一套权威状态） */
function cbPlSend(act, invId) {
  if (!NET.online) { flashChip("未联机：先攻表由 KP 维护，让他开房后再加入", true); return false; }
  netPost("/event", { room: NET.room, from: NET.id, type: "combat", payload: { act: act, invId: invId } }).catch(function () {});
  return true;
}
app.cbJoin = function () {
  var ml = myOwnInvList(), me = ml.filter(function (i) { return i.onstage; })[0] || ml[0];
  if (!me) { flashChip("先建卡并提交本团上阵，再谈加入战斗", true); switchTab("chars"); return; }
  var units = combatPub().units || [];
  var inIt = units.some(function (u) { return u.k === "inv" && u.ref === me.id; });
  if (cbPlSend(inIt ? "leave" : "join", me.id)) flashChip(inIt ? "已申请退出战斗（约 1.5 秒后先攻表更新）" : "已加入战斗：" + me.name + "（约 1.5 秒后出现在先攻表）");
};
app.cbDone = function () {
  var ml = myOwnInvList(), me = ml.filter(function (i) { return i.onstage; })[0] || ml[0];
  if (!me) { flashChip("先建卡并提交本团上阵", true); switchTab("chars"); return; }
  var mine = cUnits().filter(function (u) { return u.k === "inv" && u.ref === me.id; })[0];
  if (!mine) { flashChip("你还没在战斗序列里，先点「⚔ 加入战斗」", true); return; }
  if (cbPlSend(mine.done ? "undone" : "done", me.id)) flashChip(mine.done ? "已申请回到待行动（约 1.5 秒后更新）" : "已标记你这一轮动完手（约 1.5 秒后更新）");
};
/* KP 收 PL 的先攻请求：只认发请求那个人名下的那张卡，别人的、自己的都不动 */
function cbPlEvent(from, p) {
  var inv = p.invId ? findInv(p.invId) : null;
  if (!inv || inv.owner !== from) return false;
  var mine = combat().units.filter(function (u) { return u.k === "inv" && u.ref === inv.id; });
  if (p.act === "join") {
    if (mine.length) return false;
    cuAddInvU(inv); logShow("🛠 " + invLabel(inv) + " 加入战斗");
  } else if (p.act === "leave") {
    if (!mine.length) return false;
    combat().units = combat().units.filter(function (u) { return !(u.k === "inv" && u.ref === inv.id); });
    logShow("🛠 " + invLabel(inv) + " 退出战斗");
  } else if (p.act === "done" || p.act === "undone") {
    if (!mine.length) return false;
    var want = p.act === "done";
    if (mine.every(function (u) { return !!u.done === want; })) return false;
    mine.forEach(function (u) { u.done = want; });
  } else return false;
  cbChanged();
  return true;
}
function cbApplyDamageTo(u, raw, attackerName, weapon){
  var r = cuDamage(u, raw);
  var nm = esc(cuNameOf(u));
  var base = esc(attackerName || "—") + " 对 " + nm + " 造成 " + esc(weapon || "") + " 伤害 " + r.d;
  var e = logAdd("dice", base + (r.armor ? "（" + (Math.round(+raw || 0)) + "−护甲" + r.armor + "）" : "") + "，" + nm + " HP " + r.before + " → " + r.after);
  /* NPC 的血量、护甲只属于你这一端：同一条记录另存一份去掉这两样数字的版本，下发时顶替 */
  if (u.k === "npc") e.pub = base + (r.down ? "，" + nm + " 被击倒" : "");
  if (r.down) logShow("🛠 " + nm + " 倒地" + (u.k === "inv" ? "（HP=0 昏迷，生死由 KP 裁定）" : ""));
  renderChars(); renderSanPanel();
  return r;
}
function renderAll(){
  syncSticky();
  adoptMyInv(); syncRosterActive();
  fillInvestigatorSelects(); fillNpcCheckSelect(); fillSkillSelect(); renderDmgQuick(); renderRuleMode();
  renderChars(); renderSanPanel(); renderScenario(); renderLogView(); renderLf(); renderPool(); renderSlots(); renderBk(); renderLs(); updateActiveChip(); renderCampaignUI(); renderExplore(); renderNlComposer(); renderWhisperTargets(); renderBurnUi(); renderCombat(); renderBroadcast(); renderClock(); renderAudioUi(); renderMapView();
  modSync();   /* 换了团本就把右侧“团本原文”跟着换成这个团本记着的那份文件 */
}

function init(){
  // storage availability check
  try{ localStorage.setItem("__t","1"); localStorage.removeItem("__t"); STORAGE_OK = true; }
  catch(e){ STORAGE_OK = false; flashChip("⚠ 浏览器存储受限（可能为无痕模式）",true); }
  initCampaigns();
  state = ensureCampaignState(CUR.slug);
  state.investigators.forEach(ensureCur);
  if (window.COC_MEDIA && CUR) {
    window.COC_MEDIA.hydrateBucket(PKG, CUR.slug, function () { try { bindImgs(document); renderMapView(); } catch (e) {} });
    if (MODE === "pl") window.COC_MEDIA.hydrateBucket(PKG, "_note", function () { try { noteRenderImgs(); } catch (e) {} });
  }
  // 身份由本包定死：打开即进入，无需选择
  applyMode();
  state.investigators.forEach(ensureCur);
  bindTabs();
  bindChat();
  bindAudio();
  bindMapBoard();
  window.addEventListener("resize", syncSticky);
  bindMod();   /* 团本原文：恢复上次的形态与位置（悬浮窗），并挂上拖动/改大小的收尾监听 */
  bindNote();  /* 玩家端笔记：读本机那一本，恢复上次的形态与位置 */
  bindBc();    /* 检定广播那扇窗：恢复上次的位置与大小 */
  /* 桌面端：隐藏旧版网页包的停服勾选和 .bat 提示，展示局域网/Radmin IP 与端口切换 */
  if (window.cocDesktop) {
    var autoRow = $("srvAutoOffRow"); if (autoRow) autoRow.style.display = "none";
    var legHint = $("srvLegacyHint"); if (legHint) legHint.textContent = "桌面版内置同步服务器由应用自动托管，关闭应用时自动保存并退出；如端口被占用，可在上方直接更换端口重启。";
    var portWrap = $("desktopPortWrap"); if (portWrap) portWrap.style.display = "inline-flex";
    if (MODE === "kp") app.refreshDesktopNetInfo();
  }
  var srvCb = $("netAutoOffKp"); if (srvCb) srvCb.checked = srvAutoOff();
  app.srvProbe(); setInterval(app.srvProbe, 8000);
  /* 顶栏同步灯：先按当前状态点一次，再每秒自己走一遍“几秒前” */
  renderSyncChip(); setInterval(renderSyncChip, 1000);
  // online panel defaults
  try{ syncNetInputs(); renderNetPublic(); }catch(e){}
  document.querySelectorAll("[data-bp]").forEach(function(c){ c.onclick=function(){ app.setBp(c); }; });
  $("dcInvestigator").onchange=function(){ fillSkillSelect(); syncTargetFromSkill(true); };
  $("dcNpc").onchange=function(){ fillSkillSelect(); syncTargetFromSkill(true); syncSanInline(); };
  $("dcSkill").onchange=function(){ syncTargetFromSkill(true); syncSanInline(); };
  /* 恢复云存档设置 & 浏览器防丢守卫 */
  cloudInit();
  initBrowserStorageGuard();
  /* 若从手机/平板快捷进房页携带了迁移码或云存档包，先进房前立即还原 */
  if (MODE === "pl") {
    var pendingProf = null, pendingCloud = null;
    try { pendingProf = JSON.parse(sessionStorage.getItem("coc_pending_profile") || "null"); sessionStorage.removeItem("coc_pending_profile"); } catch (e) {}
    try { pendingCloud = JSON.parse(sessionStorage.getItem("coc_pending_cloud") || "null"); sessionStorage.removeItem("coc_pending_cloud"); } catch (e) {}
    if (pendingProf && pendingProf.__type === "coc-pl-profile") {
      applyPlProfileBundle(pendingProf, { silent: true });
    }
    if (pendingCloud && pendingCloud.account && pendingCloud.pin) {
      CLOUD.account = pendingCloud.account;
      CLOUD.pin = pendingCloud.pin;
      CLOUD.enabled = true;
      CLOUD.lastSyncAt = Date.now();
      cloudSaveCred();
      renderCloudUi();
    }
  }
  renderAll();
  /* 手机/平板/浏览器直连 KP 7788 端口：自动填入当前来源地址，并支持从快捷进房页自动加入 */
  if (!window.cocDesktop && /^https?:$/i.test(location.protocol)) {
    var basePl = $("netBasePl");
    if (basePl && !basePl.value.trim()) basePl.value = location.origin;
    var wj = null;
    try { wj = JSON.parse(sessionStorage.getItem("coc_web_join") || "null"); sessionStorage.removeItem("coc_web_join"); } catch (e) {}
    if (wj) {
      if (basePl && wj.base) basePl.value = wj.base;
      if ($("netRoomPl") && wj.room) $("netRoomPl").value = wj.room;
      if ($("netPwPl") && wj.pw) $("netPwPl").value = wj.pw;
      if ($("netNamePl") && wj.name) $("netNamePl").value = wj.name;
      if (wj.auto && wj.room && MODE !== "kp") {
        setTimeout(function () { app.netConnectPl(); }, 180);
      }
    } else if (MODE !== "kp") {
      setTimeout(function () { if (basePl && basePl.value) app.netLoadRooms(); }, 250);
    }
  }
  logShow(MODE==="kp" ? PRODUCT+" · 守密人端已就绪（"+VER+"）。祝查案顺利，愿理智长存。" : (MODE==="ob" ? PRODUCT+" · 观察者端已就绪（"+VER+"）。只读观摩模式。" : PRODUCT+" · 玩家端已就绪（"+VER+"）。愿理智长存。"));
}

/* ===== ONLINE SYNC MODULE ===== */
var NET = {
  base: "", room: "", pw: "", id: "", name: "", role: "", token: "",
  seq: 0, online: false, timer: null, poll: 1500, es: null, sseOk: false, roster: {},
  lastOkAt: 0, staleWarned: false, connFail: false,
  dirty: false, lastKpSig: "", lastPlSig: "", lastSnapSig: "", seenLog: {}, chat: [], chatSeen: {},
  moving: false, wantRoom: ""
};

function netId() {
  var v = null;
  try { v = localStorage.getItem(ls("netid_v1")); } catch (e) {}
  if (!v) { v = "n" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); try { localStorage.setItem(ls("netid_v1"), v); } catch (e) {} }
  return v;
}
function netApi(path) { var b = (NET.base || "").trim().replace(/\/+$/, ""); return b + path; }
function netPost(path, obj) {
  var bodyObj = Object.assign({}, obj || {});
  if (NET.token && !bodyObj.token) bodyObj.token = NET.token;
  if (NET.role && !bodyObj.role) bodyObj.role = NET.role;
  return fetch(netApi(path), { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(bodyObj) })
    .then(function (r) { return r.json(); });
}
function netGet(path) {
  var sep = path.indexOf("?") >= 0 ? "&" : "?";
  var q = [];
  if (NET.token) q.push("token=" + encodeURIComponent(NET.token));
  if (NET.id) q.push("id=" + encodeURIComponent(NET.id));
  if (NET.role) q.push("role=" + encodeURIComponent(NET.role));
  var url = netApi(path + (q.length ? sep + q.join("&") : ""));
  return fetch(url, { method: "GET", headers: { "Content-Type": "text/plain" } })
    .then(function (r) { return r.json(); });
}
function setNetStatus(text, ok) {
  var c = $("netStatus");
  if (c) {
    c.textContent = text;
    c.style.borderColor = (ok === false) ? "var(--danger)" : (ok ? "var(--gold)" : "");
  }
  renderSyncChip();
}
/* ---- 顶栏那枚同步灯：轮询通没通、上一次通消息是几秒前，都不用翻到“联机”页才知道 ----
   轮询 1.5 秒一次：连着三轮（5 秒）没成就算变慢，20 秒算断——服务器关了、KP 没开服、
   网断了这三种情况以前是全静的，现在灯会自己变色并提醒一次。 */
var SYNC_LATE = 5, SYNC_DOWN = 20;
function syncAgeSec(){ return NET.lastOkAt ? Math.max(0, Math.round((Date.now() - NET.lastOkAt) / 1000)) : -1; }
function syncAgo(n){ return n <= 1 ? "刚刚" : (n < 60 ? n + " 秒前" : (n < 3600 ? Math.round(n / 60) + " 分钟前" : Math.round(n / 3600) + " 小时前")); }
function renderSyncChip(){
  var c = $("syncChip"); if (!c) return;
  var age = syncAgeSec();
  c.className = "chip";
  if (!NET.online) {
    if (NET.connFail) {
      c.className = "chip dead"; c.textContent = "⚠ 连不上服务器";
      c.title = MODE === "kp"
        ? "点了“建房”但没连上：这台电脑的服务器多半没起（重双击「启动守密人端.bat」），或端口 7788 被占。团本、日志都还在本机。"
        : "点了“加入”但没连上：请 KP 重双击「启动守密人端.bat」开服，再核对地址、端口 7788、Radmin 网络。你看到的仍是上次同步下来的缓存，读缓存不需要联机。";
      return;
    }
    c.textContent = "⏹ 未联机";
    c.title = MODE === "kp" ? "没连服务器：团本、日志都在本机。去“联机”页建房即可（点这里直接过去）。"
                            : "没连服务器：你看到的仍是上次同步下来的地点·线索·在场 NPC 与记录，读缓存不需要联机（点这里去“联机”页）。";
    return;
  }
  if (age < 0) { c.className = "chip late"; c.textContent = "◐ 连接中…"; c.title = "正在与服务器通第一次消息。"; return; }
  if (age <= SYNC_LATE) {
    c.className = "chip on"; c.textContent = "● 已同步 · " + syncAgo(age);
    c.title = "每 " + Math.round(NET.poll / 1000 * 10) / 10 + " 秒与服务器通一次消息，最近一次在 " + syncAgo(age) + "。";
    return;
  }
  if (age <= SYNC_DOWN || document.visibilityState === "hidden") {
    /* 切到别的标签页时浏览器会把这里的 1.5 秒轮询降到几十秒一次，看着像断了，其实不是 */
    c.className = "chip late";
    c.textContent = (document.visibilityState === "hidden" ? "◐ 后台降频" : "◐ 同步变慢") + " · " + syncAgo(age);
    c.title = document.visibilityState === "hidden"
      ? "页面在后台，浏览器把轮询降了频，所以数字看着大——切回来就正常了。仍在重试。"
      : "连着几轮没通上消息：服务器忙、网络抖或这台电脑被浏览器降了频。仍在重试。";
    return;
  }
  c.className = "chip dead"; c.textContent = "⚠ 连不上服务器 · 最后 " + syncAgo(age);
  c.title = "最后一次通消息是 " + syncAgo(age) + "：服务器可能已经关了（「启动…bat」重开一个）或网断了。你看到的仍是上次同步的内容，通上后会自动接着走。";
  if (!NET.staleWarned) {
    NET.staleWarned = true;
    flashChip("和服务器已经断了 " + syncAgo(age) + "：服务器可能关了或网断了，现在看到的是上次同步的内容", true);
  }
}
app.syncChipClick = function () { switchTab("net"); };

/* ---------- 团本原文（只有 KP 这一端）----------
   跑团时不用另外开一个 Word / PDF 窗口：右下角「📖 团本原文」开一个右侧抽屉，原样读、能选中复制。
   记的是文件位置（FileSystemFileHandle 存 IndexedDB，按团本 slug 分开），不是文件内容：
   不复制字节、不进团本存档、不进快照、不下发给玩家；下次打开同一个团本按位置重新读那一份，
   文件被移动/重命名/删除时 getFile() 自己报错，这边就提示“不在了，请重新选”。 */
var MOD = { slug: "", name: "", kind: "", size: 0, at: 0, handle: null, url: "", text: "", paras: null, needAsk: false, lost: false, note: "", ui: { float: false, x: 0, y: 0, w: 0, h: 0 } };
/* 抽屉里此刻划中的那一段：只在内存里，划一次换一次，读新文件/换团本就清空。
   不进 state、不进快照、不落 localStorage——存进条目的只有这段文字本身。 */
var MODSEL = { text: "", title: "", len: 0, from: "", sig: "" };
var MOD_DB = ls("mod_v1"), MOD_STORE = "docs", MOD_FONT_KEY = ls("mod_font_v1"), MOD_UI_KEY = ls("mod_ui_v1");
/* 玩家端的本机笔记：全局一本（不分团本），正文 + 贴图，只写 coc_kp_note_* 这几个键（打包到玩家端会换成 coc_pl_）
   不进 state，所以团本存档、快照、导出日志、联机下发都碰不到它 */
var NOTE = { text: "", imgs: [], at: 0, pending: false, full: false, ui: { float: false, x: 0, y: 0, w: 0, h: 0 } };
var NOTE_KEY = ls("note_v1"), NOTE_IMG = ls("note_img_v1"), NOTE_UI_KEY = ls("note_ui_v1");
function modOk(){ return MODE === "kp"; }
function modKindOf(nm){
  var n = String(nm || "").toLowerCase();
  if (/\.pdf$/.test(n)) return "pdf";
  if (/\.docx$/.test(n)) return "docx";
  if (/\.(txt|md|markdown)$/.test(n)) return "text";
  if (/\.doc$/.test(n)) return "doc";
  return "";
}
function modKindLabel(k){ return k === "pdf" ? "PDF" : k === "docx" ? "Word" : k === "text" ? "文本" : ""; }
function modSize(n){ return n >= 1048576 ? (Math.round(n / 104857.6) / 10) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
function modWhen(ts){ var d = new Date(ts); return (d.getMonth() + 1) + "月" + d.getDate() + "日 " + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
function modFontPx(){ var v = +localStorage.getItem(MOD_FONT_KEY) || 14; return Math.min(22, Math.max(11, v)); }
function modSetStatus(msg, bad){
  var s = $("modStatus"); if (!s) return;
  s.textContent = msg || ""; s.className = bad ? "bad" : "";
}
function modDefaultStatus(){
  if (MOD.needAsk) return "浏览器要你再点一次头才肯读它 ↓";
  if (MOD.lost) return "上次那份不在了，重新选一下";
  if (!MOD.name) return "支持 .docx / .pdf / .txt / .md（老 .doc 先在 Word 里另存为 .docx）";
  return (MOD.handle ? "只记着位置" : "这份没记住位置（换网页要重新选）") + " · " + modKindLabel(MOD.kind) + " · " + modSize(MOD.size) + " · 上次现读 " + modWhen(MOD.at || Date.now()) + " · 每次点开都从磁盘重读" +
    (MOD.kind === "docx" || MOD.kind === "text" ? " · 划一段文字可以存成线索/地点/NPC" : "");
}
function modPaint(){
  var f = $("modFile");
  if (f) f.textContent = MOD.name ? "《" + MOD.name + "》" : "还没挂文件";
  if (MOD.note) modSetStatus(MOD.note, true); else modSetStatus(modDefaultStatus(), !!(MOD.lost || MOD.needAsk));
  var l = $("modLauncher");
  if (l) l.innerHTML = "📖 团本原文" + (MOD.name ? '<span class="dot' + (MOD.needAsk ? " ask" : "") + '"></span>' : "");
  if (l) l.title = MOD.name ? "团本原文：《" + MOD.name + "》" + (MOD.lost ? "（这份文件已经找不到了）" : "") : "把这个团本的模组原文（Word / PDF）挂在右边读，不用另外开一个文件窗口";
}
function modEmpty(){
  var b = $("modBody"); if (!b) return;
  b.className = "";
  var name = '<b>《' + esc(MOD.name) + '》</b>', btn = '<div style="margin-top:10px"><button class="sm" onclick="app.modPick()">选择文件</button></div>';
  var inner;
  if (MOD.needAsk) inner = '这个团本记着上次那份 ' + name + '。<br>浏览器每次重新打开网页都要你再点一次头才肯读它（内容不会存进工具里）。<div style="margin-top:10px"><button class="sm" onclick="app.modAllow()">允许读取这份文件</button> <button class="sm ghost" onclick="app.modPick()">换一份</button></div>';
  else if (MOD.lost) inner = '上次那份 ' + name + ' 不在原来的位置了（被移动、重命名或删掉），重新选一次即可。' + btn;
  else if (MOD.name && MOD.handle) inner = '这个团本记着 ' + name + ' 的位置。<br>内容不存进工具：<b>每次点开这个抽屉都从磁盘重读一遍</b>，你在 Word 里改了存了，再点开就是新的。' + btn;
  else if (MOD.name && !MOD.handle) inner = '这个团本上次挂过 ' + name + '，但拖进来 / 从别处选的那种文件浏览器不给位置，下次要重新点一次。' + btn;
  else inner = '还没挂文件。点「选择文件」选本机的 Word(.docx)、PDF 或 txt——<b>工具只记它在哪儿</b>，不复制内容，也不会发给玩家。' + btn;
  b.innerHTML = '<div class="mod-empty">' + inner + '</div>';
}
/* ---------- 侧挂窗公共机制（聊天 / 团本原文 / 玩家笔记共用）：钉右侧的抽屉，或飘在任意位置的悬浮窗 ---------- */
var PANEL_MIN_W = 320, PANEL_MIN_H = 240, PANEL_DOCK_MIN_W = 280, PANEL_KEEP = 60;
function pnlViewport(){ return { w: window.innerWidth || 1024, h: window.innerHeight || 700 }; }
/* 校验位置：只在「标题行还得够得着」这条底线上管——横向至少留 PANEL_KEEP 像素在屏里（可以整块拖到屏外，
   但那一行金色标题够得着就还能拖回来），纵向让标题行留在屏内。松手时用它收一下，拖动过程中不夹。 */
function pnlClamp(x, y, w, h){
  var v = pnlViewport();
  w = Math.max(PANEL_MIN_W, Math.min(w, Math.max(PANEL_MIN_W, v.w - 16)));
  h = Math.max(PANEL_MIN_H, Math.min(h, Math.max(PANEL_MIN_H, v.h - 16)));
  x = Math.max(PANEL_KEEP - w, Math.min(x, v.w - PANEL_KEEP));
  y = Math.max(0, Math.min(y, v.h - 44));           /* 标题行约 44px 高，留在屏内就还能抓 */
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}
function pnlGeom(u){
  var v = pnlViewport();
  var w = u.w || Math.min(u.defW || 560, Math.max(PANEL_MIN_W, v.w - 40));
  var h = u.h || Math.min(u.defH || 480, Math.max(PANEL_MIN_H, v.h - 150));
  var x = u.x || Math.max(8, v.w - w - 24);
  var y = u.y || Math.max(8, Math.round((v.h - h) / 3));
  return pnlClamp(x, y, w, h);
}
/* 「现在的大小就是默认大小」：第一次从抽屉换成悬浮窗时，把此刻屏幕上的方框原样搬过去。
   已经有记着的尺寸（之前悬浮过、自己拽过）就沿用自己的，不覆盖。 */
function pnlSeedFromRect(d, u){
  if (!d || !u || (u.w > 0 && u.h > 0) || !d.getBoundingClientRect) return;
  var r = null; try { r = d.getBoundingClientRect(); } catch (e) { return; }
  if (!r || !(r.width > 0) || !(r.height > 0)) return;
  var g = pnlClamp(r.left, r.top, r.width, r.height);
  u.x = g.x; u.y = g.y; u.w = g.w; u.h = g.h;
}
function pnlPlace(d, u){
  if (!d || !u.float) return;
  var g = pnlGeom(u); u.x = g.x; u.y = g.y; u.w = g.w; u.h = g.h;
  d.style.left = g.x + "px"; d.style.top = g.y + "px"; d.style.width = g.w + "px"; d.style.height = g.h + "px";
}
function pnlApply(d, u){
  if (!d) return;
  if (u.float) { d.classList.add("float"); pnlPlace(d, u); }
  else {
    d.classList.remove("float"); d.style.left = ""; d.style.top = ""; d.style.height = "";
    d.style.width = u.dw > 0 ? u.dw + "px" : "";
  }
}
/* 一扇窗以抽屉形态摆在右下角时，把同样钉在右侧的其他抽屉收起；
   悬浮窗形态飘在屏幕任意位置，不占这个角，所以不用赶。调用前要先把 open 挂上。 */
function pnlEvictDocked(id){
  var self = $(id); if (!self || !self.classList.contains("open")) return;
  var peer = { chatDrawer: CHAT.ui, modDrawer: MOD.ui, noteDrawer: NOTE.ui };
  Object.keys(peer).forEach(function (other) {
    if (other === id || peer[other].float) return;
    var d = $(other); if (d) d.classList.remove("open");
  });
}
function pnlFloatSkin(f, btn, hd, x, entry){
  if (btn) { btn.textContent = f ? "回抽屉" : "悬浮窗"; btn.title = f ? "变回钉在右侧的抽屉" : "变成可拖动、可调大小的悬浮窗，其他功能照常用"; }
  if (hd) hd.title = f ? "按住这里拖动悬浮窗；拽右下角可改大小" : "";
  if (x) x.title = f ? "隐藏悬浮窗（点右下角「" + entry + "」随时叫回来，内容还留着）" : "收起（下次点右下角「" + entry + "」）";
}
function pnlUiSave(key, u){
  try { localStorage.setItem(key, JSON.stringify({ float: !!u.float, x: u.x, y: u.y, w: u.w, h: u.h, dw: u.dw || 0 })); } catch (e) {}
}
function pnlUiLoad(key, u){
  var o = null; try { o = JSON.parse(localStorage.getItem(key) || "null"); } catch (e) {}
  if (!o) return;
  u.dw = +o.dw || 0;
  if (!o.float) return;
  u.float = true; u.x = +o.x || 0; u.y = +o.y || 0; u.w = +o.w || 0; u.h = +o.h || 0;
}
/* 原生 resize 手柄拽完（浏览器只会把尺寸写进 style），这里把新尺寸收回来并夹在合法范围内。
   抽屉形态只拽得到宽度，就把它记成「自定义的抽屉宽度」，下次点开还是这么宽。 */
function pnlResizeCheck(id, u, active, key){
  if (!active || !u) return;
  var d = $(id); if (!d || !d.style) return;
  var w = parseFloat(d.style.width), h = parseFloat(d.style.height);
  if (!(w > 0)) return;
  if (!u.float) {
    var cw = Math.round(Math.max(PANEL_DOCK_MIN_W, Math.min(w, pnlViewport().w - 32)));
    if (cw === u.dw) return;
    u.dw = cw; d.style.width = cw + "px"; pnlUiSave(key, u);
    return;
  }
  if (!(h > 0)) return;                                          /* 浏览器没写尺寸就当没拽过 */
  if (Math.round(w) === u.w && Math.round(h) === u.h) return;
  var g = pnlClamp(u.x, u.y, w, h);
  u.w = g.w; u.h = g.h; d.style.width = g.w + "px"; d.style.height = g.h + "px";
  pnlUiSave(key, u);
}
/* 恢复上次的形态与位置，再挂上「拽完改大小」和「窗口变小要收回」两个收尾监听 */
function bindPanel(id, u, ok, key, apply){
  if (!ok()) return;
  pnlUiLoad(key, u);
  apply();
  document.addEventListener("mouseup", function () { pnlResizeCheck(id, u, ok(), key); });
  window.addEventListener("resize", function () { if (u.float) pnlPlace($(id), u); });
}
function modFloatApply(){
  pnlApply($("modDrawer"), MOD.ui);
  pnlFloatSkin(!!MOD.ui.float, $("modFloatBtn"), $("modHead"), $("modX"), "📖 团本原文");
  syncCorner();
}
function bindMod(){
  bindPanel("modDrawer", MOD.ui, modOk, MOD_UI_KEY, modFloatApply);
  if (modOk() && document.addEventListener) document.addEventListener("selectionchange", modSelScan);
}
app.modFloat = function () {
  if (!modOk()) return;
  pnlSeedFromRect($("modDrawer"), MOD.ui);
  MOD.ui.float = !MOD.ui.float;
  if (!MOD.ui.float) pnlEvictDocked("modDrawer");
  modFloatApply(); pnlUiSave(MOD_UI_KEY, MOD.ui);
  MOD.note = MOD.ui.float ? "悬浮窗：按住金色标题行拖动，拽右下角改大小；底下这些功能照常用" : "已变回钉在右侧的抽屉";
  modPaint();
};
function pnlGrab(id, u, active, key, e){
  if (!active || !u.float) return;
  e = e || window.event; if (!e) return;
  var t = e.target || e.srcElement;
  if (t && t.closest && t.closest("button")) return;             /* 点 × 不带动整个窗口 */
  var d = $(id); if (!d) return;
  var sx = e.clientX || 0, sy = e.clientY || 0, ox = u.x, oy = u.y, moved = false;
  /* 拖动过程中一格不差地跟着鼠标走：整页（含屏外）都算有效位置，中途绝不夹回去——
     以前一拖到边界就被钉住不动、松手才落位，看起来像「界面不跟鼠标」。校验放到松手那一刻。 */
  var mv = function (ev) {
    ev = ev || window.event; if (!ev) return;
    u.x = ox + ((ev.clientX || 0) - sx); u.y = oy + ((ev.clientY || 0) - sy);
    d.style.left = u.x + "px"; d.style.top = u.y + "px";
    if (!moved) { moved = true; d.classList.add("mod-moving"); }  /* 拖动时挡一层，别让内嵌的 PDF 查看器吃掉鼠标 */
    if (ev.preventDefault) ev.preventDefault();
  };
  var up = function () {
    document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up);
    d.classList.remove("mod-moving");
    if (!moved) return;
    var g = pnlClamp(u.x, u.y, u.w, u.h);           /* 松手才收：把标题行留在屏里，窗丢不了 */
    u.x = g.x; u.y = g.y; d.style.left = g.x + "px"; d.style.top = g.y + "px";
    pnlUiSave(key, u);
  };
  document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
  return false;
}
app.modGrab = function (e) { return pnlGrab("modDrawer", MOD.ui, modOk(), MOD_UI_KEY, e); };
function modUnload(){
  if (MOD.url) { try { URL.revokeObjectURL(MOD.url); } catch (e) {} }
  modSelHide();
  MOD.url = ""; MOD.text = ""; MOD.paras = null; MOD.needAsk = false; MOD.lost = false; MOD.note = "";
  MOD.pdfTextMode = false; MOD.pdfBuf = null; MOD.searchQ = ""; MOD.hits = []; MOD.hitIdx = -1;
  var pbtn = $("modPdfTextBtn"); if (pbtn) pbtn.style.display = "none";
  var toc = $("modToc"); if (toc) { toc.classList.remove("open"); toc.innerHTML = ""; }
  var sin = $("modSearchIn"); if (sin) sin.value = "";
  var sc = $("modSearchCount"); if (sc) sc.textContent = "";
}
function modHighlightHtml(rawText, q) {
  var safe = esc(rawText).replace(/\n/g, "<br>");
  if (!q) return safe;
  var escQ = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  try {
    return safe.replace(new RegExp(escQ, "gi"), function (m) { return '<mark class="mhit">' + m + "</mark>"; });
  } catch (e) { return safe; }
}
function modRerender(){
  if (MOD.kind === "pdf" && !MOD.pdfTextMode) return;
  var b = $("modBody"); if (!b) return;
  var px = modFontPx(), ps = MOD.paras || [], q = String(MOD.searchQ || "").trim();
  b.className = "";
  b.innerHTML = '<div style="font-size:' + px + 'px">' + (ps.length ? ps.map(function (p, idx) {
    return '<p class="mod-p' + (p.h ? " h" : "") + '" data-pidx="' + idx + '">' + modHighlightHtml(p.t, q) + "</p>";
  }).join("") : '<div class="mod-empty">这份文件里没读到文字。</div>') + "</div>";
  MOD.hits = q ? Array.prototype.slice.call(b.querySelectorAll("mark.mhit")) : [];
  MOD.hitIdx = MOD.hits.length ? 0 : -1;
  var sc = $("modSearchCount");
  if (sc) sc.textContent = q ? (MOD.hits.length ? ("1/" + MOD.hits.length) : "0 命中") : "";
  if (MOD.hits.length) {
    MOD.hits[0].classList.add("cur");
    MOD.hits[0].scrollIntoView({ behavior: "smooth", block: "center" });
  }
  modBuildToc();
}
function modBuildToc(){
  var toc = $("modToc"); if (!toc) return;
  var ps = MOD.paras || [], heads = [];
  ps.forEach(function (p, idx) { if (p.h) heads.push({ idx: idx, t: p.t }); });
  toc.innerHTML = heads.length ? heads.map(function (h) {
    return '<button class="mod-toc-item" onclick="app.modTocJump(' + h.idx + ')">' + esc(h.t) + "</button>";
  }).join("") : '<div class="dim">未识别到章节标题（DOCX 标题样式 / Markdown # 标题会自动列入目录）</div>';
}
app.modSearch = function (val) {
  var inp = $("modSearchIn");
  if (val === "" && inp) inp.value = "";
  MOD.searchQ = String(val || "").trim();
  if (MOD.kind === "pdf" && !MOD.pdfTextMode) {
    if (MOD.searchQ) flashChip("PDF 请先点上方「提取文字」再进行全文搜索与划选", true);
    return;
  }
  modRerender();
};
app.modSearchStep = function (dir) {
  if (!MOD.hits || !MOD.hits.length) return;
  if (MOD.hits[MOD.hitIdx]) MOD.hits[MOD.hitIdx].classList.remove("cur");
  MOD.hitIdx = (MOD.hitIdx + (dir || 1) + MOD.hits.length) % MOD.hits.length;
  var cur = MOD.hits[MOD.hitIdx];
  cur.classList.add("cur");
  cur.scrollIntoView({ behavior: "smooth", block: "center" });
  var sc = $("modSearchCount"); if (sc) sc.textContent = (MOD.hitIdx + 1) + "/" + MOD.hits.length;
};
app.modTocToggle = function () {
  var toc = $("modToc"); if (!toc) return;
  if (MOD.kind === "pdf" && !MOD.pdfTextMode) { flashChip("PDF 请先点「提取文字」再查看目录", true); return; }
  modBuildToc();
  toc.classList.toggle("open");
};
app.modTocJump = function (idx) {
  var b = $("modBody"); if (!b) return;
  var p = b.querySelector('[data-pidx="' + idx + '"]');
  if (p) {
    p.scrollIntoView({ behavior: "smooth", block: "start" });
    p.style.background = "rgba(200,162,75,.2)";
    setTimeout(function () { p.style.background = ""; }, 1400);
  }
  var toc = $("modToc"); if (toc) toc.classList.remove("open");
};
app.modTogglePdfText = function () {
  if (!modOk() || MOD.kind !== "pdf") return;
  var btn = $("modPdfTextBtn");
  if (MOD.pdfTextMode) {
    MOD.pdfTextMode = false;
    if (btn) btn.textContent = "提取文字";
    var b = $("modBody"); b.className = "pdf";
    b.innerHTML = '<iframe src="' + MOD.url + '" title="团本原文 PDF"></iframe>';
    modSelHide();
    return;
  }
  if (!MOD.pdfBuf) { flashChip("请重新选择该 PDF 文件以提取文字", true); return; }
  if (!window.COC_PDF) { flashChip("PDF 文本提取模块未加载", true); return; }
  modSetStatus("正在提取 PDF 文本…");
  window.COC_PDF.extractPdfText(MOD.pdfBuf).then(function (paras) {
    if (!paras || !paras.length) {
      modSetStatus("这份 PDF 可能是纯扫描图片版，未提取到可编辑文字", true);
      flashChip("未提取到文字（可能是扫描版 PDF）", true);
      return;
    }
    MOD.paras = paras;
    MOD.text = paras.map(function (p) { return p.t; }).join("\n\n");
    MOD.pdfTextMode = true;
    if (btn) btn.textContent = "回原版 PDF";
    modRerender();
    modSetStatus("PDF 文本视图：共 " + MOD.text.length + " 字 · 可全文搜索与划选存为线索/地点/NPC");
  }).catch(function (e) {
    modSetStatus("PDF 文本提取失败：" + (e.message || e), true);
  });
};
/* ---------- 划选原文 → 存成条目（只有 KP 这一端，Word / txt / md）----------
   选中哪段就只把那段文字装进新条目的正文；文件本身照旧只记位置，不进团本存档、不进快照、不发给玩家。
   PDF 这一档做不到：它是内嵌查看器原样渲染的另一份文档，宿主页面读不到里面的选区。 */
function modSelNorm(s){
  return String(s || "").replace(/\r/g, "").replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
/* 选区起点落在正文的哪一段（.mod-p）；不在 #modBody 里就不算，免得把聊天、日志里的选中当成原文 */
function modSelPara(sel, body){
  if (!sel || !sel.rangeCount || !body) return null;
  var r = null; try { r = sel.getRangeAt(0); } catch (e) { return null; }
  var n = r && r.startContainer; if (!n) return null;
  var el = n.nodeType === 1 ? n : n.parentNode, guard = 0;
  while (el && el !== body && guard++ < 64) {
    if (el.classList && el.classList.contains("mod-p")) return el;
    el = el.parentNode;
  }
  return null;
}
function modSelHeadline(p){
  var h = p, guard = 0;
  while (h && guard++ < 400) {
    if (h.classList && h.classList.contains("h")) return String(h.textContent || "").trim();
    h = h.previousSibling ? h.previousSibling : h.previousElementSibling;
  }
  return "";
}
function modShortTitle(s){
  var t = String(s || "").replace(/\s+/g, " ").trim();
  t = t.replace(/^《+/, "").replace(/》+$/, "").replace(/^[#*\-·>]+\s*/, "");
  var stop = t.search(/[。！？?!]/);
  if (stop >= 4 && stop <= 24) t = t.slice(0, stop);
  t = t.replace(/[，。、；：！？,.;:!?'"“”‘’\s]+$/, "");
  if (t.length > 24) {
    var cut = t.slice(0, 24), b = Math.max(cut.lastIndexOf(" "), Math.max(cut.lastIndexOf("，"), cut.lastIndexOf("、")));
    t = b > 6 ? cut.slice(0, b) : cut;
  }
  return t.slice(0, 30);
}
function modSelScan(){
  if (!modOk() || (MOD.kind === "pdf" && !MOD.pdfTextMode)) { if (MODSEL.text) modSelHide(); return; }
  var body = $("modBody"), sel = window.getSelection && window.getSelection();
  var p = modSelPara(sel, body);
  var txt = p ? modSelNorm(sel.toString()) : "";
  if (!txt) { if (MODSEL.text) modSelHide(); return; }
  var head = modSelHeadline(p);
  MODSEL.text = txt; MODSEL.len = txt.length;
  MODSEL.title = modShortTitle(head || txt.split("\n")[0]);
  MODSEL.from = head ? "标题" : "首句";
  modSelPaint();
}
function modSelPaint(){
  var s = $("modSel"); if (!s) return;
  if (!MODSEL.text) { s.className = "mod-sel"; s.innerHTML = ""; MODSEL.sig = ""; return; }
  var sig = MODSEL.len + "|" + MODSEL.title;
  if (sig === MODSEL.sig && s.innerHTML) return;
  MODSEL.sig = sig;
  var t = MODSEL.title || "（这段没有合适的开头可当名字）";
  s.className = "mod-sel on";
  s.innerHTML = '<span class="dim">选中 ' + MODSEL.len + ' 字 · 按' + MODSEL.from + '命名</span>' +
    '<button class="sm" data-modsel="clue" title="新建一条线索，正文就是这段选中文字">🔎 存为线索</button>' +
    '<button class="sm" data-modsel="loc" title="在当前这一层新建一个地点，公开描述就是这段选中文字">📍 存为地点</button>' +
    '<button class="sm" data-modsel="npc" title="新建一个 NPC，这段进他只有你看得见的隐藏信息">👤 存为 NPC</button>' +
    '<span class="mod-sel-name" title="条目名字（进条目可以再改）：' + esc(t) + '">' + esc(t) + '</span>' +
    '<div class="spacer"></div>' +
    '<button class="sm ghost" data-modsel="hide" title="这次不存">✕</button>';
  s.querySelectorAll("[data-modsel]").forEach(function (el) {
    el.onclick = function () { var k = el.getAttribute("data-modsel"); if (k === "hide") modSelHide(); else app.modSelTo(k); };
  });
}
function modSelHide(){ MODSEL.text = ""; MODSEL.len = 0; MODSEL.title = ""; MODSEL.from = ""; modSelPaint(); }
app.modSelHold = function (e) {
  /* 按住这一排别把选区弄丢：不 preventDefault 的话，mousedown 会先清掉正文里的选中 */
  e = e || window.event; if (e && e.preventDefault) e.preventDefault(); return false;
};
app.modSelTo = function (kind) {
  if (!modOk()) return;
  if (!MODSEL.text) { MOD.note = "先在原文里用鼠标划一段文字，这一排才会出来"; modPaint(); return; }
  var sc = state.scenario, text = MODSEL.text, title = modShortTitle(MODSEL.title) || "";
  if (!title) title = kind === "clue" ? "原文线索" : kind === "loc" ? "原文地点" : "原文人物";
  var lab = kind === "clue" ? "线索" : kind === "loc" ? "地点" : "NPC";
  if (kind === "clue") {
    var c = { id: uid(), refs: [], title: title, text: text, revealed: false, lines: [], open: true };
    sc.clues.push(c); save(); switchTab("scenario"); renderClues(); focusRowName("cluerow_" + c.id);
  } else if (kind === "loc") {
    var l = { id: uid(), parent: LOCFocus || null, refs: [], name: title, desc: text, secret: "", revealed: false, lines: [] };
    sc.locations = sc.locations || []; sc.locations.push(l); LOCFocus = l.id;
    save(); switchTab("scenario"); renderLocations(); focusRowName("locrow_" + l.id);
  } else {
    var n = { id: uid(), refs: [], name: title, role: "", hrole: "", hpub: false, stats: "", checks: [], appear: [], secret: text, lines: [], open: true };
    sc.npcs = sc.npcs || []; sc.npcs.push(n); save(); switchTab("scenario"); renderNpcs(); focusRowName("npcrow_" + n.id);
  }
  modSelHide();
  flashChip("已存为" + lab + "：" + title + "（正文 " + text.length + " 字）");
};
function modUnesc(s){
  return String(s).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, function (m, h) { try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return m; } })
    .replace(/&#(\d+);/gi, function (m, d) { try { return String.fromCodePoint(+d); } catch (e) { return m; } })
    .replace(/&amp;/g, "&");
}
function modStreamBuf(s){
  return new Promise(function (res, rej) {
    var rd = s.getReader(), chunks = [], len = 0;
    (function step(){ rd.read().then(function (r) {
      if (r.done) { var u = new Uint8Array(len), o = 0; chunks.forEach(function (c) { u.set(c, o); o += c.length; }); res(u.buffer); }
      else { chunks.push(r.value); len += r.value.length; step(); }
    }).catch(rej); })();
  });
}
function modInflate(raw){
  if (typeof DecompressionStream !== "function" || typeof Blob !== "function") return Promise.reject(new Error("这台电脑的浏览器解不开 .docx（版本太旧）"));
  var stream;
  try { stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw")); } catch (e) { return Promise.reject(e); }
  return modStreamBuf(stream).then(function (buf) { return new TextDecoder("utf-8").decode(new Uint8Array(buf)); });
}
/* .docx 就是个 zip：从尾部的目录记录找到 word/document.xml，再按本地头里的偏移取正文，deflate 交给自己解压 */
function modUnzipText(buf, want){
  var u = new Uint8Array(buf), dv = new DataView(buf), n = u.length, eocd = -1, k;
  for (k = n - 22; k >= 0; k--) { if (u[k] === 0x50 && u[k + 1] === 0x4b && u[k + 2] === 0x05 && u[k + 3] === 0x06) { eocd = k; break; } }
  if (eocd < 0) return Promise.reject(new Error("这个 .docx 读不出压缩包目录"));
  var count = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true);
  for (var e = 0; e < count; e++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true),
        el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true), name = "", c2;
    for (c2 = 0; c2 < nl; c2++) name += String.fromCharCode(u[p + 46 + c2]);
    if (name === want) {
      var ln = dv.getUint16(lho + 26, true), le = dv.getUint16(lho + 28, true), st = lho + 30 + ln + le, raw = u.subarray(st, st + csize);
      return method === 0 ? Promise.resolve(new TextDecoder("utf-8").decode(raw)) : modInflate(raw);
    }
    p += 46 + nl + el + cl;
  }
  return Promise.reject(new Error("这个 .docx 里没有正文（word/document.xml）"));
}
function modDocxParas(xml){
  var out = [], m, re = /<w:p\b[^>]*?(?:\/>|>[\s\S]*?<\/w:p>)/g;
  while ((m = re.exec(xml))) {
    var body = m[0], sty = /w:pStyle[^>]*w:val="([^"]+)"/.exec(body), t, tRe = /<w:(t|tab|br|cr)\b[^>]*?(?:\/>|>([^<]*)<)/g, txt = "";
    while ((t = tRe.exec(body))) txt += t[1] === "tab" ? "\t" : (t[1] === "t" ? (t[2] || "") : "\n");
    txt = modUnesc(txt).replace(/[\t\u00a0]+$/g, "").replace(/^[\t\u00a0]+/g, "").trim();
    if (!txt) continue;
    var sv = sty ? sty[1] : "";
    out.push({ t: txt, h: /heading|标题|title/i.test(sv) && !/toc|footer|header/i.test(sv) });
  }
  return out;
}
function modTextParas(s){
  return String(s || "").split(/\r\n|\n|\r/).map(function (line) {
    var h = /^(#{1,4})\s+/.test(line);
    return { t: h ? line.replace(/^#{1,4}\s+/, "") : line, h: h };
  }).filter(function (p) { return p.t; });
}
function modShowPdf(file){
  if (MOD.url) { try { URL.revokeObjectURL(MOD.url); } catch (e) {} }
  MOD.url = URL.createObjectURL(new Blob([file], { type: "application/pdf" }));
  var b = $("modBody"); b.className = "pdf";
  b.innerHTML = '<iframe src="' + MOD.url + '" title="团本原文 PDF"></iframe>';
}
function modDb(){
  return new Promise(function (res, rej) {
    if (!window.indexedDB) { rej(new Error("no-idb")); return; }
    var q; try { q = indexedDB.open(MOD_DB, 1); } catch (e) { rej(e); return; }
    q.onupgradeneeded = function () { var d = q.result; if (!d.objectStoreNames.contains(MOD_STORE)) d.createObjectStore(MOD_STORE, { keyPath: "slug" }); };
    q.onsuccess = function () { res(q.result); };
    q.onerror = function () { rej(q.error || new Error("idb")); };
  });
}
function modRecGet(slug){
  return modDb().then(function (d) { return new Promise(function (res) {
    var r = d.transaction(MOD_STORE, "readonly").objectStore(MOD_STORE).get(slug);
    r.onsuccess = function () { d.close(); res(r.result || null); };
    r.onerror = function () { d.close(); res(null); };
  }); }).catch(function () { return null; });
}
function modRecPut(rec){
  return modDb().then(function (d) { return new Promise(function (res) {
    try {
      var r = d.transaction(MOD_STORE, "readwrite").objectStore(MOD_STORE).put(rec);
      r.onsuccess = function () { d.close(); res(true); };
      r.onerror = function () { d.close(); res(false); };
    } catch (e) { d.close(); res(false); }
  }); }).catch(function () { return false; });
}
function modRecDel(slug){
  return modDb().then(function (d) { return new Promise(function (res) {
    try {
      var r = d.transaction(MOD_STORE, "readwrite").objectStore(MOD_STORE).delete(slug);
      r.onsuccess = function () { d.close(); res(true); };
      r.onerror = function () { d.close(); res(false); };
    } catch (e) { d.close(); res(false); }
  }); }).catch(function () { return false; });
}
function modPerm(h, ask){
  if (!h) return Promise.resolve("granted");
  if (typeof (ask ? h.requestPermission : h.queryPermission) !== "function") return Promise.resolve("granted");
  try { return Promise.resolve((ask ? h.requestPermission : h.queryPermission).call(h, { mode: "read" })); } catch (e) { return Promise.reject(e); }
}
/* 拿到一个文件就按类型排显示；persist 时把位置记进 IndexedDB（只有真句柄记得住） */
function modTake(file, handle, persist, quiet){
  if (!file) return Promise.resolve(false);
  var kind = modKindOf(file.name);
  if (kind === "doc") { MOD.note = "老版 .doc 读不了：在 Word 里「另存为」选 .docx 再导入"; modPaint(); modEmpty(); return Promise.resolve(false); }
  if (!kind) { MOD.note = "只支持 .docx / .pdf / .txt / .md，这份是：" + (file.name || "未知文件"); modPaint(); return Promise.resolve(false); }
  modUnload();
  MOD.slug = CUR ? CUR.slug : ""; MOD.name = file.name; MOD.kind = kind; MOD.size = file.size || 0; MOD.at = Date.now(); MOD.handle = handle || null;
  modPaint();
  var job;
  if (kind === "pdf") {
    job = file.arrayBuffer().then(function (buf) {
      MOD.pdfBuf = buf;
      modShowPdf(file);
      var pbtn = $("modPdfTextBtn"); if (pbtn) { pbtn.style.display = ""; pbtn.textContent = "提取文字"; }
      return true;
    });
  }
  else if (kind === "docx") job = file.arrayBuffer().then(function (b) { return modUnzipText(b, "word/document.xml"); }).then(function (xml) {
      MOD.paras = modDocxParas(xml); MOD.text = MOD.paras.map(function (p) { return p.t; }).join("\n\n"); modRerender();
    });
  else job = file.text().then(function (s) { MOD.paras = modTextParas(s); MOD.text = MOD.paras.map(function (p) { return p.t; }).join("\n"); modRerender(); });
  return job.then(function () {
    MOD.note = "";
    if (persist && MOD.slug) modRecPut({ slug: MOD.slug, name: MOD.name, kind: MOD.kind, size: MOD.size, at: MOD.at, handle: handle || null });
    modPaint(); flashChip(quiet ? "已现读《" + MOD.name + "》：" + (MOD.kind === "pdf" ? modSize(MOD.size) : MOD.text.length + " 字") : "团本原文已挂上：" + MOD.name);
    return true;
  }).catch(function (e) {
    MOD.kind = ""; MOD.text = ""; MOD.paras = null; MOD.note = "读这份文件失败：" + ((e && e.message) || e); modPaint();
    $("modBody").className = ""; $("modBody").innerHTML = '<div class="mod-empty">读不出来：' + esc(String((e && e.message) || e || "未知错误")) + '<div style="margin-top:10px"><button class="sm" onclick="app.modPick()">换一个文件</button></div></div>';
    return false;
  });
}
function modReadHandle(h, persist, quiet){
  if(h && h.desktopPath){
    return window.cocDesktop.readModule(h.desktopPath).then(function(r){
      var bin=atob(r.data), bytes=new Uint8Array(bin.length);
      for(var i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
      return modTake(new File([bytes], r.name), h, !!persist, !!quiet);
    }).catch(function(e){
      MOD.lost=true; MOD.note="原文件读不到：" + (e.message || e); modPaint(); modEmpty();
    });
  }
  return h.getFile().then(function (f) { return modTake(f, h, !!persist, !!quiet); }).catch(function () {
    MOD.lost = true; modPaint(); modEmpty();
  });
}
/* 每次点开抽屉都走这里：向磁盘要当下那份文件，不用上一次的解析结果 */
function modReadNow(){
  if (!MOD.handle) {
    /* 拖进来的那种文件认不出地址：这次读到的内容还在屏幕上，但要提醒它不会跟着本机改动更新 */
    if (MOD.text || MOD.kind === "pdf") modSetStatus("这份没记住位置（拖进来的）：要读到你在本机改的新内容，点「选择文件」重选一次", true);
    else modEmpty();
    return;
  }
  modSetStatus("正在从磁盘读《" + MOD.name + "》…");
  modPerm(MOD.handle, false).then(function (gr) {
    if (gr === "granted") modReadHandle(MOD.handle, true, true);
    else { MOD.needAsk = true; modPaint(); modEmpty(); }
  }).catch(function () { MOD.lost = true; modPaint(); modEmpty(); });
}
function modSync(force, readNow){
  if (!modOk()) return;
  var slug = CUR ? CUR.slug : "";
  if (!force && slug === MOD.slug) { modPaint(); if (readNow) modReadNow(); return; }
  modUnload(); MOD.slug = slug; MOD.name = ""; MOD.handle = null;
  modRecGet(slug).then(function (rec) {
    if (MOD.slug !== slug) return;                 /* 期间又换了团本，这次结果作废 */
    if (!rec || !rec.name) { MOD.name = ""; modPaint(); modEmpty(); return; }
    MOD.name = rec.name; MOD.kind = modKindOf(rec.name); MOD.size = rec.size || 0; MOD.at = rec.at || 0; MOD.handle = rec.handle || null;
    modPaint();
    if (readNow || pnlOpen("modDrawer")) modReadNow(); else modEmpty();   /* 平时只认位置，抽屉开着才现读 */
  });
}
// 抽屉形态和右下角那几枚入口抢同一个角：抽屉一开就让位；悬浮窗飘在哪儿都行，入口留着当“隐藏/叫回”的开关
function pnlOpen(id){ var d = $(id); return !!(d && d.classList.contains("open")); }
function syncCorner(){
  var hide = (pnlOpen("chatDrawer") && !CHAT.ui.float) || (pnlOpen("modDrawer") && !MOD.ui.float) || (pnlOpen("noteDrawer") && !NOTE.ui.float) ? "none" : "";
  ["chatLauncher", "modLauncher", "noteLauncher"].forEach(function (id) { var el = $(id); if (el) el.style.display = hide; });
}
app.modToggle = function (open) {
  if (!modOk()) return;
  var d = $("modDrawer"); if (!d) return;
  var want = (open === undefined) ? !d.classList.contains("open") : !!open;
  if (want) modFloatApply();
  if (want) d.classList.add("open"); else d.classList.remove("open");
  if (want && !MOD.ui.float) pnlEvictDocked("modDrawer");
  if (!want) modSelHide();
  syncCorner();
  if (want) modSync(false, true);   /* 每次点开都重新读一遍磁盘上那份文件 */
};
app.modPick = function () {
  if (!modOk()) return;
  if (!CUR) { ui.tell("先选一个团本"); return; }
  if (window.cocDesktop) {
    window.cocDesktop.openModule().then(function(filePath){
      if(filePath) modReadHandle({desktopPath:filePath}, true, false);
    }).catch(function(e){ MOD.note="没选成功：" + (e.message || e); modPaint(); });
    return;
  }
  if (typeof window.showOpenFilePicker === "function") {
    window.showOpenFilePicker({ multiple: false, excludeAcceptAllOption: false,
      types: [{ description: "团本（Word / PDF / 文本）", accept: {
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
        "application/pdf": [".pdf"], "text/plain": [".txt", ".md", ".markdown"] } }] })
      .then(function (hs) { var h = hs && hs[0]; if (!h) return null; return modPerm(h, true).then(function (gr) {
        if (gr !== "granted") { MOD.note = "没拿到读取许可，这份看不了"; modPaint(); return false; }
        return modReadHandle(h, true);
      }); })
      .catch(function (e) { if (e && e.name === "AbortError") return; MOD.note = "没选成功：" + ((e && e.message) || e); modPaint(); });
    return;
  }
  var i = $("modPickInput"); if (i) { i.value = ""; i.click(); }
};
app.modUsePick = function (el) { if (!modOk()) return; var f = el && el.files && el.files[0]; if (f) modTake(f, null, true); };
app.modAllow = function () {
  if (!modOk()) return;
  var h = MOD.handle;
  if (!h) { MOD.note = "这份没记住位置，点「选择文件」手动选"; modPaint(); return; }
  modPerm(h, true).then(function (gr) {
    if (gr === "granted") { MOD.needAsk = false; modReadHandle(h, true, true); }
    else { MOD.note = "还是没拿到读取许可，点「选择文件」手动选一次"; modPaint(); }
  }).catch(function () { MOD.lost = true; modPaint(); modEmpty(); });
};
app.modCopy = function () {
  if (!modOk()) return;
  if (MOD.kind === "pdf") { MOD.note = "PDF 是原样渲染的：直接用鼠标选中文字再 Ctrl+C 就能复制"; modPaint(); return; }
  if (!MOD.text) { MOD.note = "还没有可读的文字"; modPaint(); return; }
  var done = function () { flashChip("已复制全文（" + MOD.text.length + " 字）"); };
  /* 三档：剪贴板 API → execCommand → 自己把正文全选上，让用户按 Ctrl+C；成没成都据实说 */
  var pick = function () {
    var b = $("modBody"), sel = window.getSelection && window.getSelection();
    if (!b || !document.createRange || !sel) { MOD.note = "这台浏览器不让代抄：用鼠标选中正文再 Ctrl+C"; modPaint(); return; }
    var r = document.createRange(); r.selectNodeContents(b);
    sel.removeAllRanges(); sel.addRange(r);
    MOD.note = "自动复制没成：全文已经帮你选中，按 Ctrl+C 就行"; modPaint();
  };
  var viaTa = function () {
    var ta = document.createElement("textarea"); ta.value = MOD.text;
    ta.style.position = "fixed"; ta.style.left = "-9999px"; ta.style.top = "0";
    document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = !!document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove(); return ok;
  };
  var tryTa = function () { if (viaTa()) done(); else pick(); };
  if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(MOD.text).then(done, tryTa);
  else tryTa();
};
app.modFont = function (d) {
  var v = Math.min(22, Math.max(11, modFontPx() + (+d || 0)));
  try { localStorage.setItem(MOD_FONT_KEY, String(v)); } catch (e) {}
  modRerender(); MOD.note = "字号 " + v + "px（Word/文本才有字号，PDF 用查看器自己的缩放）"; modPaint();
};
app.modForget = function () {
  if (!modOk()) return;
  var slug = CUR ? CUR.slug : "";
  if (!MOD.name) { MOD.note = "这个团本本来就没记着文件"; modPaint(); return; }
  ui.ask("不再记着《" + MOD.name + "》？", { title: "忘记团本文件", icon: "🗑", ok: "忘记",
    tip: "只清掉这个团本记住的文件位置——你本机那份 Word / PDF 不会被动，别的团本也不受影响。" }).then(function (yes) {
    if (!yes) return;
    modRecDel(slug); modUnload(); MOD.slug = slug; MOD.name = ""; MOD.handle = null;
    modPaint(); modEmpty(); flashChip("已不再记着这份团本文件");
  });
};
app.modDrag = function (e) { if (!modOk()) return; if (e && e.preventDefault) e.preventDefault(); var d = $("modDrawer"); if (d) d.classList.add("mod-drop"); return false; };
app.modDragEnd = function () { var d = $("modDrawer"); if (d) d.classList.remove("mod-drop"); };
app.modDropFile = function (e) {
  if (!modOk()) return; if (e && e.preventDefault) e.preventDefault();
  var d = $("modDrawer"); if (d) d.classList.remove("mod-drop");
  var f = e && e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) modTake(f, null, true);
  return false;
};

/* ---------- 玩家端的本机笔记（只有 PL 这一端）----------
   右下角「📝 笔记」开一抽屉（也能换成悬浮窗）：里面就是本地一本记事本，随便打字、Ctrl+V 粘截图、
   点「贴图」选图、或把图片文件拖进来。全局一本，不跟团本切换。
   存的只有本机 localStorage 三个键：note_v1（正文 + 贴图清单 + 上次保存时间）、note_img_v1#<id>（每张贴图的缩略数据）、
   note_ui_v1（抽屉还是悬浮窗和位置大小）。它不在 state 里，所以团本存档、快照、导出日志、联机下发都带不上它；
   「复制」只写剪贴板，不生成任何文件。 */
function noteOk(){ return MODE === "pl"; }
function noteImgKey(id){ return NOTE_IMG + "#" + id; }
function noteImgGet(id){
  if (!id) return "";
  if (window.COC_MEDIA) return window.COC_MEDIA.get(PKG, "_note", id, noteImgKey(id));
  try { return localStorage.getItem(noteImgKey(id)) || ""; } catch (e) { return ""; }
}
function noteImgPut(id, data){
  if (window.COC_MEDIA) return window.COC_MEDIA.put(PKG, "_note", id, data, noteImgKey(id));
  try { localStorage.setItem(noteImgKey(id), data); return true; } catch (e) { return false; }
}
function noteImgDrop(id){
  if (window.COC_MEDIA) { window.COC_MEDIA.drop(PKG, "_note", id, noteImgKey(id)); return; }
  try { localStorage.removeItem(noteImgKey(id)); } catch (e) {}
}
function noteImgBytes(){
  if (window.COC_MEDIA) return window.COC_MEDIA.usedBytes("_note", NOTE_IMG + "#");
  var pre = NOTE_IMG + "#", n = 0;
  try {
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(pre) === 0) n += (localStorage.getItem(k) || "").length + k.length; }
  } catch (e) {}
  return n;
}
function noteCount(){ return (NOTE.text || "").length; }
function noteLoad(){
  var o = null; try { o = JSON.parse(localStorage.getItem(NOTE_KEY) || "null"); } catch (e) {}
  if (!o || typeof o !== "object") return;
  NOTE.text = String(o.text || "");
  NOTE.imgs = Array.isArray(o.imgs) ? o.imgs.filter(function (m) { return m && m.id; }) : [];
  NOTE.at = +o.at || 0;
}
function noteSave(){
  if (!noteOk()) return false;
  NOTE.pending = false;
  var ts = Date.now();
  try { localStorage.setItem(NOTE_KEY, JSON.stringify({ text: NOTE.text, imgs: NOTE.imgs, at: ts })); NOTE.at = ts; NOTE.full = false; }
  catch (e) { NOTE.full = true; }          /* 本机存储满了：文字留在屏幕上，别装作存好了 */
  notePaint();
  if (typeof scheduleCloudBackup === "function") scheduleCloudBackup();
  return !NOTE.full;
}
function noteStatus(msg, bad){
  var s = $("noteStatus"); if (!s) return;
  s.textContent = msg || "「贴图」选图、Ctrl+V 粘截图、图片也能直接拖进来 · 这本笔记只存本机：不发 KP、不进团本存档和快照、导出日志里也没有";
  s.className = bad ? "bad" : "";
}
function notePaint(){
  var s = $("noteSaved");
  if (s) s.textContent = NOTE.full ? "存不上：这台电脑的本地存储满了"
    : NOTE.pending ? "正在写… " + noteCount() + " 字 · " + NOTE.imgs.length + " 张贴图"
    : NOTE.at ? "已存本机 · " + modWhen(NOTE.at) + " · " + noteCount() + " 字 · " + NOTE.imgs.length + " 张贴图"
    : (noteCount() || NOTE.imgs.length ? "还没存上" : "还没写");
  var l = $("noteLauncher");
  if (l) l.innerHTML = "📝 笔记" + (noteCount() || NOTE.imgs.length ? '<span class="dot"></span>' : "");
}
function noteFloatApply(){
  pnlApply($("noteDrawer"), NOTE.ui);
  pnlFloatSkin(!!NOTE.ui.float, $("noteFloatBtn"), $("noteHead"), $("noteX"), "📝 笔记");
  syncCorner();
}
function bindNote(){
  bindPanel("noteDrawer", NOTE.ui, noteOk, NOTE_UI_KEY, noteFloatApply);
  if (!noteOk()) return;
  noteLoad(); noteRender();
}
function noteRender(){
  var t = $("noteText"); if (t) t.value = NOTE.text;
  noteRenderImgs(); notePaint(); noteStatus();
}
function noteRenderImgs(){
  var b = $("noteImgs"); if (!b) return;
  var list = NOTE.imgs || [];
  b.innerHTML = '<div class="imgrow"><span class="dim imgcap">贴图</span>' + list.map(function (m) {
    return '<span class="imgcell" data-noteview="' + m.id + '" title="' + esc(m.name || "图片") + " · " + (m.w || "?") + "×" + (m.h || "?") + " · " + (m.kb || "?") +
      'KB · 点开看大图（只在本机）"><img data-notesrc="' + m.id + '" alt="">' +
      '<button class="sm danger imgdel" data-notedel="' + m.id + '" title="删掉这张贴图（笔记文字不动）">×</button>' +
      (noteImgGet(m.id) ? "" : '<span class="imgmiss">本机缺图</span>') + "</span>";
  }).join("") + '<button class="imgadd" onclick="app.notePick()" title="从本机选图片，可多选；自动等比压到长边 1600、不裁剪">+ 贴图</button></div>';
  b.querySelectorAll("[data-notesrc]").forEach(function (im) {
    var d = noteImgGet(im.getAttribute("data-notesrc"));
    if (d) im.src = d; else im.className = "gone";
  });
  b.querySelectorAll("[data-noteview]").forEach(function (c) {
    c.onclick = function (ev) {
      var t = ev && ev.target;
      if (t && t.getAttribute && t.getAttribute("data-notedel")) return;
      noteViewImg(c.getAttribute("data-noteview"));
    };
  });
  b.querySelectorAll("[data-notedel]").forEach(function (btn) {
    btn.onclick = function (ev) { if (ev) { ev.stopPropagation(); ev.preventDefault(); } app.noteDelImg(btn.getAttribute("data-notedel")); };
  });
}
function noteViewImg(id){
  var data = noteImgGet(id);
  if (!data) { flashChip("这张贴图不在本机了（换过浏览器或清过本地存储）", true); return; }
  var box = $("imgModal"); if (!box) return;
  var m = null; (NOTE.imgs || []).forEach(function (x) { if (x && x.id === id) m = x; });
  var im = $("imgModalImg"); if (im) im.src = data;
  var cap = $("imgModalCap");
  if (cap) cap.textContent = ((m && m.name) || "图片") + " · " + ((m && m.w) || "?") + "×" + ((m && m.h) || "?") + " · " + ((m && m.kb) || "?") + "KB · 只在你这台电脑";
  box.style.display = "flex";
}
/* 一张张排队压小再存：任何一张失败都如实报，不谎称「已贴好」 */
function noteAddFiles(files){
  var list = (files || []).filter(function (f) { return f && /^image\//i.test(f.type || ""); });
  var rejected = (files || []).length - list.length;
  if (!noteOk()) return Promise.resolve(0);
  if (!list.length) { noteStatus(rejected ? "拖来的不是图片文件，笔记只收图片" : "", !!rejected); return Promise.resolve(0); }
  noteStatus("正在把 " + list.length + " 张图压小存进本机…");
  var added = 0, failed = 0, chain = Promise.resolve();
  list.forEach(function (f) {
    chain = chain.then(function () { return fileToImg(f).then(function (r) {
      if (noteImgBytes() + r.data.length > IMG_BUDGET) { failed++; return; }
      var id = uid();
      if (!noteImgPut(id, r.data)) { failed++; NOTE.full = true; return; }
      NOTE.imgs.push({ id: id, name: r.name || "image.jpg", w: r.w, h: r.h, kb: Math.round(r.data.length / 1024) });
      added++;
    }).catch(function () { failed++; }); });
  });
  return chain.then(function () {
    noteSave(); noteRenderImgs();
    if (added) flashChip("已贴进 " + added + " 张图（只存本机，不会发给 KP）");
    if (failed) flashChip("有 " + failed + " 张贴图没存进来：本机存储快到上限（浏览器约 5MB），删几张再试", true);
    noteStatus(failed ? "有 " + failed + " 张没存进来：本机存储快到上限，先删几张贴图" : (added ? "已贴 " + added + " 张：点开看大图，× 只删那一张" : ""), !!failed);
    return added;
  });
}
app.noteToggle = function (open) {
  if (!noteOk()) return;
  var d = $("noteDrawer"); if (!d) return;
  var want = (open === undefined) ? !d.classList.contains("open") : !!open;
  if (want) {
    noteFloatApply();
    d.classList.add("open");
    if (!NOTE.ui.float) pnlEvictDocked("noteDrawer");
    noteRender();
    var t = $("noteText"); if (t && t.focus) setTimeout(function () { t.focus(); }, 30);
  } else { app.noteBlur(); d.classList.remove("open"); }
  syncCorner();
};
var noteTimer = null;
app.noteTyped = function () {
  if (!noteOk()) return;
  var t = $("noteText"); if (!t) return;
  NOTE.text = String(t.value || ""); NOTE.pending = true; notePaint();
  if (noteTimer) clearTimeout(noteTimer);
  noteTimer = setTimeout(function () { noteTimer = null; noteSave(); }, 450);
};
app.noteBlur = function () {
  if (!noteOk()) return;
  if (!noteTimer) return;
  clearTimeout(noteTimer); noteTimer = null; noteSave();
};
app.notePaste = function (e) {
  if (!noteOk()) return;
  var items = e && e.clipboardData && e.clipboardData.items;
  if (!items || !items.length) return;
  var files = [];
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (it && it.kind === "file" && /^image\//i.test(it.type || "") && it.getAsFile) { var f = it.getAsFile(); if (f) files.push(f); }
  }
  if (!files.length) return;                       /* 纯文字就让它照常粘进记事本 */
  if (e.preventDefault) e.preventDefault();
  noteAddFiles(files);
  return false;
};
app.notePick = function () { if (!noteOk()) return; var i = $("notePickInput"); if (i) { i.value = ""; i.click(); } };
app.noteUsePick = function (el) {
  if (!noteOk()) return;
  var fs = el && el.files ? Array.prototype.slice.call(el.files) : [];
  if (el) el.value = "";
  noteAddFiles(fs);
};
app.noteDelImg = function (id) {
  if (!noteOk() || !id) return;
  ui.ask("删掉这张贴图？", { title: "删除贴图", icon: "🖼", ok: "删除", danger: true,
    tip: "只删这一张，笔记文字和其他贴图不动。这张图本来就只存在你这台电脑的浏览器里，删了找不回来。" }).then(function (yes) {
    if (!yes) return;
    NOTE.imgs = (NOTE.imgs || []).filter(function (m) { return m.id !== id; });
    noteImgDrop(id); noteSave(); noteRenderImgs();
    noteStatus(NOTE.imgs.length ? "已删一张，还剩 " + NOTE.imgs.length + " 张贴图" : "贴图都删完了：记事本只剩文字");
  });
};
app.noteClear = function () {
  if (!noteOk()) return;
  if (!noteCount() && !NOTE.imgs.length) { noteStatus("这本笔记本来就是空的"); return; }
  ui.ask("清空这本笔记？", { title: "清空笔记", icon: "🗑", ok: "清空", danger: true,
    tip: "文字 " + noteCount() + " 字、贴图 " + NOTE.imgs.length + " 张一起删，不可恢复。删的只是本机这本笔记：团本存档、快照、跑团记录本来就不含它，不会跟着变。" }).then(function (yes) {
    if (!yes) return;
    (NOTE.imgs || []).forEach(function (m) { noteImgDrop(m.id); });
    NOTE.imgs = []; NOTE.text = ""; NOTE.pending = false;
    var t = $("noteText"); if (t) t.value = "";
    noteSave(); noteRenderImgs(); noteStatus("这本笔记已清空：只动了你这台电脑，KP 那边本来就没有它"); flashChip("笔记已清空（只动了你这台电脑）");
  });
};
app.noteCopy = function () {
  if (!noteOk()) return;
  if (!noteCount()) { noteStatus("笔记里还没写字，没东西可复制", true); return; }
  var txt = NOTE.text + (NOTE.imgs.length ? "\n\n（另有 " + NOTE.imgs.length + " 张贴图只在这台电脑上，不跟着文字复制）" : "");
  var done = function () { flashChip("已复制 " + noteCount() + " 字到剪贴板（不生成文件）"); };
  var viaTa = function () {
    var ta = document.createElement("textarea"); ta.value = txt;
    ta.style.position = "fixed"; ta.style.left = "-9999px"; ta.style.top = "0";
    document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = !!document.execCommand("copy"); } catch (e) { ok = false; }
    if (ta.remove) ta.remove();
    return ok;
  };
  var tryTa = function () { if (viaTa()) done(); else noteStatus("这台浏览器不让代抄：点进记事本 Ctrl+A 全选再 Ctrl+C", true); };
  if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, tryTa);
  else tryTa();
};
app.noteFloat = function () {
  if (!noteOk()) return;
  pnlSeedFromRect($("noteDrawer"), NOTE.ui);
  NOTE.ui.float = !NOTE.ui.float;
  if (!NOTE.ui.float) pnlEvictDocked("noteDrawer");
  noteFloatApply(); pnlUiSave(NOTE_UI_KEY, NOTE.ui);
  flashChip(NOTE.ui.float ? "笔记已变成悬浮窗：按住金色标题行拖动，拽右下角改大小" : "笔记已变回钉在右侧的抽屉");
};
app.noteGrab = function (e) { return pnlGrab("noteDrawer", NOTE.ui, noteOk(), NOTE_UI_KEY, e); };
app.noteDrag = function (e) { if (!noteOk()) return; if (e && e.preventDefault) e.preventDefault(); var d = $("noteDrawer"); if (d) d.classList.add("mod-drop"); return false; };
app.noteDragEnd = function () { var d = $("noteDrawer"); if (d) d.classList.remove("mod-drop"); };
app.noteDropFile = function (e) {
  if (!noteOk()) return; if (e && e.preventDefault) e.preventDefault();
  var d = $("noteDrawer"); if (d) d.classList.remove("mod-drop");
  var fs = e && e.dataTransfer && e.dataTransfer.files;
  if (fs && fs.length) noteAddFiles(Array.prototype.slice.call(fs));
  return false;
};

/* tag locally-created objects so ownership survives relay */
function ensureTags() {
  /* 未联机时 NET.id 是空串，本机卡就带着空 owner 存着；加入房间后要把这些卡认领到当前连接身份下，
     否则备团期建好的卡在联机后会被当成别人的卡（只读、也不会提交给 KP）。观察者不认领：他手上的卡全是下发的副本 */
  if (canAct()) state.investigators.forEach(function (inv) { if (inv.owner == null || inv.owner === "") inv.owner = NET.id; });
  state.log.forEach(function (e) {
    if (!e.id) e.id = uid();
    if (!e.by && NET.id) { e.by = NET.id; e.byName = whoSign(); }
  });
}
function myLogs() { return state.log.filter(function (e) { return e.by === NET.id; }); }

/* build the PUBLIC view KP broadcasts + per-player privateViews (server filters strictly by clientId) */
function redactView() {
  ensureTags();
  var sc = state.scenario || {}, ck = clock();
  var privateViews = {};
  function addPriv(ownerId, kind, obj) {
    if (!ownerId) return;
    if (!privateViews[ownerId]) privateViews[ownerId] = { clues: [], locations: [] };
    privateViews[ownerId][kind].push(obj);
  }
  var locs = [];
  var privLocRaw = [];
  (sc.locations || []).forEach(function (l) {
    var vt = Array.isArray(l.visibleTo) ? l.visibleTo.filter(Boolean) : [];
    var dto = { id: l.id, parent: l.parent, name: l.name, desc: l.desc, revealed: true, refs: l.refs || [], imgs: l.imgs || [], pubAt: +l.pubAt || 0, map: null };
    if (l.revealed && !vt.length) locs.push({ raw: l, dto: dto });
    else if (vt.length) privLocRaw.push({ raw: l, dto: dto, vt: vt });
  });
  var clues = [];
  (sc.clues || []).forEach(function (c) {
    var vt = Array.isArray(c.visibleTo) ? c.visibleTo.filter(Boolean) : [];
    var dto = { id: c.id, title: c.title, text: c.text, revealed: true, refs: c.refs || [], imgs: c.imgs || [], pubAt: +c.pubAt || 0 };
    if (c.revealed && !vt.length) clues.push(dto);
    else if (vt.length) vt.forEach(function (oid) { addPriv(oid, "clues", Object.assign({ secretOnly: true }, dto)); });
  });
  var _revLoc = {}; locs.forEach(function (x) { _revLoc[x.dto.id] = 1; });
  var npcs = (sc.npcs || []).map(function (n) {
    var ap = (n.appear || []).filter(function (a) { return a.visible && _revLoc[a.loc]; }).map(function (a) { return { loc: a.loc, visible: true }; });
    return { id: n.id, name: n.name, role: n.role, hrole: n.hpub ? String(n.hrole || "") : "", hpub: !!n.hpub, stats: "", checks: [], appear: ap, refs: n.refs || [], imgs: n.imgs || [] };
  }).filter(function (n) { return n.appear.length > 0; });

  /* Redact location maps with strict visibility context */
  var pubLocMap = {}, pubClueMap = {}, pubNpcMap = {}, invMap = {};
  locs.forEach(function (x) { pubLocMap[x.dto.id] = { name: x.dto.name, hasMap: !!(x.raw.map && x.raw.map.imgId) }; });
  clues.forEach(function (c) { pubClueMap[c.id] = { title: c.title }; });
  npcs.forEach(function (n) { pubNpcMap[n.id] = { name: (n.name || "NPC") + npcHtag(n) }; });
  roster().forEach(function (inv) { invMap[inv.id] = { name: invPlain(inv), dead: !!(inv.status && inv.status.dead) }; });
  var pubMapCtx = { pubLocMap: pubLocMap, pubClueMap: pubClueMap, pubNpcMap: pubNpcMap, invMap: invMap };
  function filterRefsBy(arr, lMap, cMap, nMap) {
    if (!Array.isArray(arr) || !arr.length) return [];
    return arr.filter(function (r) {
      if (!r || !r.id || r.pub === false) return false;
      if (r.t === "l") return !!lMap[r.id];
      if (r.t === "c") return !!cMap[r.id];
      if (r.t === "n") return !!nMap[r.id];
      return false;
    });
  }
  clues.forEach(function (c) { c.refs = filterRefsBy(c.refs, pubLocMap, pubClueMap, pubNpcMap); });
  npcs.forEach(function (n) { n.refs = filterRefsBy(n.refs, pubLocMap, pubClueMap, pubNpcMap); });
  var outLocs = locs.map(function (x) {
    x.dto.refs = filterRefsBy(x.dto.refs, pubLocMap, pubClueMap, pubNpcMap);
    if (x.raw.map && window.COC_MAP) x.dto.map = window.COC_MAP.redactMap(x.raw.map, pubMapCtx);
    return x.dto;
  });
  privLocRaw.forEach(function (x) {
    x.vt.forEach(function (oid) {
      var locMapForPl = Object.assign({}, pubLocMap);
      locMapForPl[x.dto.id] = { name: x.dto.name, hasMap: !!(x.raw.map && x.raw.map.imgId) };
      var clueMapForPl = Object.assign({}, pubClueMap);
      ((privateViews[oid] && privateViews[oid].clues) || []).forEach(function (pc) { clueMapForPl[pc.id] = { title: pc.title }; });
      var copy = Object.assign({ secretOnly: true }, x.dto, { refs: filterRefsBy(x.dto.refs, locMapForPl, clueMapForPl, pubNpcMap) });
      if (x.raw.map && window.COC_MAP) {
        copy.map = window.COC_MAP.redactMap(x.raw.map, { pubLocMap: locMapForPl, pubClueMap: clueMapForPl, pubNpcMap: pubNpcMap, invMap: invMap });
      }
      addPriv(oid, "locations", copy);
    });
  });

  var logs = state.log.filter(function (e) { return !e.priv; }).map(function (e) {
    var o = {}; for (var k in e) { if (Object.prototype.hasOwnProperty.call(e, k)) o[k] = e[k]; }
    if (e.pub) { o.text = e.pub; delete o.pub; }
    if (Array.isArray(o.refs) && o.refs.length) o.refs = filterRefsBy(o.refs, pubLocMap, pubClueMap, pubNpcMap);
    return o;
  });
  var cb = combat();
  return {
    title: sc.title || CUR.name, scenes: sc.scenes || [],
    locations: outLocs, clues: clues, npcs: npcs,
    activeMapLocId: (sc.activeMapLocId && _revLoc[sc.activeMapLocId]) ? sc.activeMapLocId : null,
    privateViews: privateViews,
    running: !!state.running,
    ruleMode: ruleMode(),
    houseRules: houseRules(),
    clock: { on: !!ck.on, t: ck.t },
    investigators: roster(),
    combat: { on: !!cb.on, round: +cb.round || 0, units: (cb.units || []).map(function (u) {
      var o = { u: u.u, k: u.k, ref: u.ref, idx: +u.idx || 0, name: u.name, side: u.side, done: !!u.done, down: !!u.down };
      if (u.k === "inv") { o.dex = +u.dex || 0; }
      return o;
    }) },
    bcast: bcView(),
    log: logs
  };
}

function upsertInvs(list, opts) {
  opts = opts || {};
  var mode = opts.mode || "";
  var changed = false;
  var seen = {};
  (list || []).forEach(function (inv) {
    if (!inv || !inv.id) return;
    seen[inv.id] = 1;
    var idx = -1;
    for (var k = 0; k < state.investigators.length; k++) { if (state.investigators[k].id === inv.id) { idx = k; break; } }
    if (mode === "pl_receiving") {
      /* 若 KP 把某张卡改绑给了当前设备（即使本机之前没有这张卡，或此前是队友只读副本），自动认领上阵 */
      if (canAct() && inv.owner && inv.owner === NET.id && (idx < 0 || !isOwnInv(state.investigators[idx]))) {
        var adopted = JSON.parse(JSON.stringify(inv));
        adopted.owner = NET.id;
        adopted.onstage = 1;
        state.investigators.forEach(function (x) { if (x.id !== adopted.id && x.onstage) x.onstage = 0; });
        if (idx >= 0) state.investigators[idx] = adopted; else state.investigators.push(adopted);
        state.myInvId = adopted.id;
        state.active = adopted.id;
        changed = true; return;
      }
      /* 若 KP 已把我原本操控的这张卡改绑给了别人，本机自动交出控制权、恢复为队友只读副本 */
      if (idx >= 0 && isOwnInv(state.investigators[idx]) && inv.owner && inv.owner !== NET.id) {
        if (state.myInvId === inv.id) state.myInvId = "";
        inv.onstage = 0;
        state.investigators[idx] = inv;
        changed = true; return;
      }
      /* 差异检查一：自己那张不复制。KP 只是把它连同落账回显过来——
         跑团中取回他改的数值（随身物品与本团上阵状态仍以本机为准），备团期连回显都不收，绝不生成第二份。 */
      if (isOwnInv(inv) || inv.owner === NET.id) {
        if (state.running && idx >= 0) {
          var merged = {};
          Object.keys(inv).forEach(function (key) { merged[key] = inv[key]; });
          merged.items = state.investigators[idx].items;
          merged.onstage = state.investigators[idx].onstage;
          state.investigators[idx] = merged;
          changed = true;
        }
        return;
      }
      /* 差异检查二：队友的卡是只读副本，“本团上阵”是别人自己的状态，不跟着过来 */
      inv.onstage = 0;
      if (idx >= 0) { state.investigators[idx] = inv; } else { state.investigators.push(inv); }
      changed = true; return;
    }
    if (mode === "kp_receiving_pl") {
      /* KP accepting PL push. Running => PL 只对自己卡的“随身物品”，以及跑团中会被机制改动的两个数（理智 / 幸运当前值）有权威；其余数值由 KP 落账。 */
      if (state.running && idx >= 0) {
        var mine = state.investigators[idx];
        if ("items" in inv) mine.items = inv.items;
        if (Array.isArray(inv.weapons)) mine.weapons = inv.weapons;
        if (inv.growth && typeof inv.growth === "object") mine.growth = Object.assign({}, mine.growth || {}, inv.growth);
        if (mine.san && inv.san && inv.san.cur != null) mine.san.cur = clamp(+inv.san.cur || 0, 0, 99);
        if (inv.sanDayLoss != null) mine.sanDayLoss = +inv.sanDayLoss || 0;
        if (inv.sanDayStart != null) mine.sanDayStart = +inv.sanDayStart;
        if (mine.luck && inv.luck && inv.luck.cur != null) mine.luck.cur = clamp(+inv.luck.cur || 0, 0, 99);
        changed = true; return;
      }
      if (idx >= 0) { state.investigators[idx] = inv; } else { state.investigators.push(inv); }
      changed = true; return;
    }
    /* legacy default (no mode) */
    if (isOwnInv(inv) || inv.owner === NET.id) return;
    if (idx >= 0) { state.investigators[idx] = inv; } else { state.investigators.push(inv); }
    changed = true;
  });
  /* 差异检查三：KP 下发的名单就是本团花名册。队友撤回上阵或删卡后不再出现，本机那份副本跟着清掉；
     自己那张与本机自留的卡永远保留，不参与剪枝。 */
  if (mode === "pl_receiving" && list) {
    var before = state.investigators.length;
    state.investigators = state.investigators.filter(function (i) { return isLocalInv(i) || seen[i.id]; });
    if (state.investigators.length !== before) changed = true;
  }
  return changed;
}
function mergeLogById(list) {
  var changed = false;
  /* KP 的 log 是「最新在前」，逐条 unshift 会把同批收到的多条翻转成旧在上；倒序喂进来才保持新在前 */
  (list || []).slice().reverse().forEach(function (e) {
    if (!e || !e.id) return;
    if (NET.seenLog[e.id]) return;
    NET.seenLog[e.id] = 1;
    var exists = state.log.some(function (x) { return x.id === e.id; });
    if (!exists) { state.log.unshift(e); changed = true; }
  });
  if (state.log.length > 5000) state.log.length = 5000;
  return changed;
}
function primeSeen() { state.log.forEach(function (e) { if (e.id) NET.seenLog[e.id] = 1; }); }

/* PL applies KP public snapshot (local-only; PL world tabs stay kp-only) */
/* public-scenario signature: lets PL repaint when KP merely reveals / edits / attaches an image,
   i.e. when neither the investigator list nor the log changed. */
/* 索引（关联）是跑团中途最常增删的东西：只数条数会漏，把 “类型+目标id” 列表一起算进签名 */
function refSig(o) { return ((o && o.refs) || []).map(function (r) { return r.t + r.id + (r.pub === false ? ":0" : ":1"); }).join(","); }
/* 先攻表单独算一段：谁在序列里、什么顺序、动没动手、倒没倒、第几轮，任一样变了 PL 就要重画 */
function cbSig(c) {
  if (!c) return "-";
  return [(c.on ? 1 : 0), (+c.round || 0), (c.units || []).map(function (u) {
    return [u.u, u.k, u.ref, +u.idx || 0, u.name || "", u.done ? 1 : 0, u.down ? 1 : 0, +u.dex || 0].join(".");
  }).join("|")].join("/");
}
function hrSig(hr) {
  var h = R.normalizeHouseRules(hr);
  return R.HOUSE_RULE_ITEMS.map(function (it) { return h[it.key] ? "1" : "0"; }).join("") + ":" + (h.customNote || "");
}
function viewSig(v) {
  if (!v) return "";
  function ent(list, f) { return (list || []).map(f).join("|"); }
  var ms = function (m) { return window.COC_MAP ? window.COC_MAP.mapSig(m) : "-"; };
  return [
    v.title || "", v.running ? 1 : 0, v.ruleMode || "house", hrSig(v.houseRules), v.activeMapLocId || "",
    ent(v.locations, function (l) { return l.id + ":" + (l.revealed ? 1 : 0) + ":" + (l.parent || "") + ":" + (l.name || "") + ":" + (l.desc || "").length + ":" + ((l.imgs || []).length) + ":" + refSig(l) + ":" + ms(l.map); }),
    ent(v.clues, function (c) { return c.id + ":" + (c.revealed ? 1 : 0) + ":" + (c.title || "") + ":" + (c.text || "").length + ":" + ((c.imgs || []).length) + ":" + refSig(c); }),
    ent(v.npcs, function (n) { return n.id + ":" + (n.name || "") + ":" + (n.role || "") + ":" + (n.hpub ? 1 : 0) + ":" + (n.hrole || "") + ":" + (n.appear || []).map(function (a) { return a.loc; }).join(",") + ":" + ((n.imgs || []).length) + ":" + refSig(n); }),
    cbSig(v.combat), bcSig(v.bcast), ckSig(v.clock)
  ].join("/");
}
/* 团内时钟：关着就没这一列，开着就把分钟数算进签名——KP 推一次时间，玩家那边就要重画一次 */
function ckSig(c) { return (c && c.on) ? "1:" + Math.round(+c.t || 0) : "0"; }
/* ---- KP 一公开，玩家这边自动过去看 ----
   地点/线索刚公开不再只在跑团对话里留一行：自动切到「地点·见闻」、跳到刚公开的那一条并描一圈金边。
   连续公开多条只认最后一条：网页每 1.5 秒才拉到一次快照，所以等待窗口比轮询长一点，
   连着公开几条会被并成一次跳转（新的顶掉还没落地的旧的），玩家不用一趟趟点回来；
   那条在落地前被收回，就取消这次跳转。等待最多延到 3.5 秒，免得一直在公开的 KP 把玩家吊着。 */
var plShown = { room: null, primed: 0, seen: {}, timer: 0, last: "", deadAt: 0 };
function plShowItem(p) {
  if (bcPending()) { flashChip("刚公开了" + p.label + "，检定还没掷完，没帮你切页"); return; }
  var ae = document.activeElement;
  if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || "")) { flashChip("刚公开了" + p.label + "，你在打字，没帮你切页"); return; }
  switchTab("explore");
  var el = null;
  if (p.k === "c") el = $("expclue_" + p.id);
  else {
    var sel = $("expLoc"); if (!sel) return;
    if (![].some.call(sel.options, function (o) { return o.value === p.id; })) return;
    sel.value = p.id; app.expLocChanged(); el = $("expLocDesc");
  }
  if (!el) return;   /* 已收回或还没渲染出来就不打扰 */
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.style.boxShadow = "0 0 0 2px var(--gold2)";
  setTimeout(function () { el.style.boxShadow = ""; }, 2400);
  flashChip("刚公开了" + p.label + "，已带你过去");
}
function plAutoShow(v) {
  /* 观察者也一样跟过去看：这只是切页与描边，不写任何东西 */
  if (!v || (NET.role !== "pl" && NET.role !== "ob")) return;
  if (plShown.room !== NET.room) { plShown.room = NET.room; plShown.primed = 0; plShown.seen = {}; }
  var cur = {}, items = [];
  (v.clues || []).forEach(function (c) { cur["c" + c.id] = 1; items.push({ k: "c", id: c.id, at: +c.pubAt || 0, label: "线索《" + (c.title || "（无名）") + "》" }); });
  (v.locations || []).forEach(function (l) { cur["l" + l.id] = 1; items.push({ k: "l", id: l.id, at: +l.pubAt || 0, label: "地点「" + (l.name || "（无名）") + "」" }); });
  var fresh = items.filter(function (it) { return !plShown.seen[it.k + it.id]; });
  plShown.seen = cur;
  if (!plShown.primed) { plShown.primed = 1; return; }   /* 刚连上/刚刷新：已有的公开内容不算“刚公开” */
  if (plShown.last && !cur[plShown.last]) {              /* 那条在落地前被收回 → 取消这次跳转 */
    clearTimeout(plShown.timer); plShown.timer = 0; plShown.deadAt = 0; plShown.last = "";
  }
  if (!fresh.length) return;
  fresh.sort(function (a, b) { return a.at - b.at; });
  var pick = fresh[fresh.length - 1];
  var now = Date.now();
  if (!plShown.deadAt) plShown.deadAt = now + 3500;      /* 最多延到这个点，之后不再往后推 */
  var wait = Math.max(500, Math.min(1600, plShown.deadAt - now));
  clearTimeout(plShown.timer);
  plShown.timer = setTimeout(function () { plShown.timer = 0; plShown.deadAt = 0; plShown.last = ""; plShowItem(pick); }, wait);
  plShown.last = pick.k + pick.id;
}
function applySnap(v) {
  if (!v) return;
  adoptMyInv();
  state.scenario = state.scenario || { title: "", scenes: [], locations: [], clues: [], npcs: [] };
  if (v.title != null) state.scenario.title = v.title;
  if (v.scenes) state.scenario.scenes = v.scenes;
  if (v.locations) state.scenario.locations = v.locations;
  if (v.clues) state.scenario.clues = v.clues;
  if (v.npcs) state.scenario.npcs = v.npcs;
  var prevActiveMap = state.scenario.activeMapLocId || null;
  state.scenario.activeMapLocId = v.activeMapLocId || null;
  state.running = !!v.running;
  if (v.ruleMode === "7e" || v.ruleMode === "house" || v.ruleMode === "strict3") state.ruleMode = v.ruleMode;
  if (v.houseRules && typeof v.houseRules === "object") state.houseRules = R.normalizeHouseRules(v.houseRules);
  /* 团内时钟整个跟 KP 走：他关了就这边也不多这一列，他推了时间这边下一次打戳就用新时刻 */
  if (v.clock && typeof v.clock.t === "number") state.clock = { on: !!v.clock.on, t: v.clock.t };
  state.combatPub = (v.combat && Array.isArray(v.combat.units)) ? v.combat : { on: false, round: 0, units: [] };
  /* 检定广播：KP 没在广播时这里是 null，玩家这边的弹窗和锁页就地解除 */
  BC_PUB = (v.bcast && Array.isArray(v.bcast.targets)) ? v.bcast : null;
  var a = upsertInvs(v.investigators || [], {mode: "pl_receiving"});
  var b = mergeLogById(v.log || []);
  var vs = viewSig(v), vc = (vs !== NET.lastSnapSig);
  NET.lastSnapSig = vs;
  if (a || b || vc) { save(); renderAll(); }
  renderNetPublic();
  plAutoShow(v);
  if (state.scenario.activeMapLocId && state.scenario.activeMapLocId !== prevActiveMap && plShown.primed) {
    onProjectedMapChanged(state.scenario.activeMapLocId);
  }
}
/* KP 把这张卡移出了本团：本机卡与数值都留着，只把「本团上阵」撤下来，免得玩家以为自己还在场上 */
function plWasKicked(p) {
  var inv = p.invId ? findInv(p.invId) : null;
  if (!inv || !isOwnInv(inv) || !inv.onstage) return;
  inv.onstage = 0;
  save(); renderAll(); renderNetPublic(); publishNow();
  logShow("守密人把「" + invLabel(inv) + "」移出了本团：你的上阵已撤回，卡还在本机，想归队再点一次「📤 提交本团上阵」。");
  flashChip("KP 把你移出了本团", true);
}

/* 掷骰/发言后立即推送一次，不等 1.5s 轮询 */
function publishNow(){
  if(!NET.online) return;
  if(NET.role === "kp"){ NET.dirty = true; NET.lastKpSig = kpSig(); publishSnapshot(); }
  else { NET.lastPlSig = plSig(); publishPl(); }
}

/* ---- publish ---- */
function publishSnapshot() {
  if (NET.role !== "kp" || !NET.online) return;
  /* ob 这一枚不进 redactView（不改视图签名，也不给玩家多推记录）：它只告诉观察者端"这次能不能留在房间里" */
  return netPost("/event", { room: NET.room, from: NET.id, type: "snapshot", payload: { view: redactView(), ob: !!state.obAllow } })
    .then(function (r) { if (r && r.ok) NET.dirty = false; }).catch(function () {});
}
function publishPl() {
  if (NET.role !== "pl" || !NET.online) return;
  ensureTags();
  /* 只把「本团上阵」的卡交给 KP：PL 本机其他调查员不会进入这个团。
     owner 换成当前连接身份，KP 那边的“谁上阵了”和剪枝才认得出这是同一个玩家重连后的同一张卡。 */
  var on = onstageInvs();
  var restamped = on.some(function (i) { return i.owner !== NET.id; });
  on.forEach(function (i) { i.owner = NET.id; });
  if (restamped) save();
  return netPost("/event", { room: NET.room, from: NET.id, type: "pl", payload: { inv: on, log: myLogs() } })
    .catch(function () {});
}
/* KP 端收 PL 的牌：PL 不再上报的卡（撤回上阵、删卡）要从本团调查员里移除。
   只清理 owner 等于这个 PL 的卡，绝不碰 KP 自己的卡和其他 PL 的卡。 */
function prunePlInvs(from, list) {
  if (NET.role !== "kp" || !from || !list) return false;
  var keep = {};
  list.forEach(function (i) { if (i && i.id) keep[i.id] = 1; });
  var gone = [];
  state.investigators = state.investigators.filter(function (i) {
    if (i.owner !== from || keep[i.id]) return true;
    gone.push(i); return false;
  });
  if (!gone.length) return false;
  if (state.active && gone.some(function (i) { return i.id === state.active; })) state.active = state.investigators[0] ? state.investigators[0].id : null;
  return true;
}

/* cheap signatures for auto-republish on change */
function kpSig() {
  var v = redactView(); var c = 0;
  v.clues.forEach(function (x) { c += (x.title || "").length + (x.text || "").length; });
  v.locations.forEach(function (x) { c += (x.name || "").length + (x.desc || "").length; });
  v.npcs.forEach(function (x) { c += (x.name || "").length + (x.role || "").length + (x.hpub ? (x.hrole || "").length : 0) + x.appear.length; });
  /* 索引增删不改任何正文字数，早先的签名察觉不到，PL 端就一直不刷新；这里把它们单独算一段 */
  var rf = [];
  [v.clues, v.locations, v.npcs, v.log].forEach(function (list) { (list || []).forEach(function (x) { rf.push(refSig(x)); }); });
  var mp = (v.locations || []).map(function (l) { return window.COC_MAP ? window.COC_MAP.mapSig(l.map) : "-"; }).join(";");
  var pvSig = v.privateViews ? JSON.stringify(v.privateViews).length : 0;
  var ownSig = roster().map(function (i) { return i.id + ":" + (i.owner || ""); }).join(",");
  return v.locations.length + "/" + v.clues.length + "/" + v.npcs.length + "/" + c + "/" + roster().length + "/" + ownSig + "/" + (state.log[0] ? state.log[0].id : "0") + "/" + (v.log ? v.log.length : 0) + "/" + (state.running ? 1 : 0) + "/" + ruleMode() + "/" + hrSig(state.houseRules) + "/" + (v.activeMapLocId || "") + "/" + mp + "/" + pvSig + "/" + imgSig(v) + "/" + rf.join(";") + "/" + cbSig(v.combat) + "/" + bcSig(state.bcast) + "/" + ckSig(v.clock);
}
function plSig() { ensureTags(); var h = 0; var on = onstageInvs(); on.forEach(function (i) { var s = (i.name||"") + "|" + (i.items||"") + "|" + (i.concept||"") + "|" + (i.occupation||"") + "|" + (i.hp && i.hp.cur) + "|" + (i.san && i.san.cur) + "|" + (i.luck && i.luck.cur) + "|" + (i.mp && i.mp.cur) + "|" + JSON.stringify(i.attributes||{}) + "|" + JSON.stringify(i.skills||{}); for (var k = 0; k < s.length; k++) { h = (h * 31 + s.charCodeAt(k)) >>> 0; } }); return on.length + "/" + myLogs().length + "/" + (state.log[0] ? state.log[0].id : "0") + "/" + h; }

/* ============================================================
   检定广播 —— KP 一次把几个检定项摊给几个调查员，各人挑一项点了就掷
   state.bcast 只有 KP 那一份是权威的：
     { id, at, note, opts:[{k,name}], targets:[invId], answers:{invId:{k,name,roll,target,verdict,at}}, closed }
   opts 存的是 checkOptsFor() 的键（__san / attr:xx / skill:侦查 …），目标值不写死：
   每个玩家在自己那端按同一把键取自己卡上的数值，同一句「侦查」各掷各的。
   PL 拿到的是 bcView() 里的那一份，只放在内存（BC_PUB），不进存档：
   重开页面顶多等一次快照就能恢复，不会把一个已经结束或已经换团的广播留在锁页状态里。
   别人的出目不进这份视图——那些本来就跟着掷骰记录进共享对话。
   交齐或 KP 撤回就自动收起，PL 的弹窗和锁页同时解除。 */
var BC_PUB = null;
function bcSig(b) {
  if (!b) return "-";
  var done = b.answers ? Object.keys(b.answers) : (b.answered || []);
  return [b.id, (b.opts || []).map(function (o) { return o.k; }).join(","), (b.targets || []).join(","),
    done.slice().sort().join("|"), b.closed ? 1 : 0].join("/");
}
/* 下发给玩家的那一份：closed 之后一律不再下发，弹窗自然消失 */
function bcView() {
  var b = state.bcast;
  if (!b || b.closed) return null;
  return { id: b.id, at: +b.at || 0, note: b.note || "", targets: (b.targets || []).slice(),
    opts: (b.opts || []).map(function (o) { return { k: o.k, name: o.name }; }), answered: Object.keys(b.answers || {}) };
}
function bcDoneN(b) { return b ? Object.keys(b.answers || {}).length : 0; }
function bcFull(b) { return !!b && bcDoneN(b) >= (b.targets || []).length; }
function bcWho(b, id) { var inv = findInv(id); return inv ? invLabel(inv) : "（不在册的调查员）"; }
/* 汇总一行：谁掷了什么、出目/目标/判级，没交的写「没交」 */
function bcSummary(b) {
  return (b.targets || []).map(function (id) {
    var a = (b.answers || {})[id];
    return bcWho(b, id) + "：" + (a ? a.name + " " + a.roll + "/" + a.target + " " + (a.verdict || "") : "没交");
  }).join("；");
}
function bcStart(opts, targets, note) {
  var os = (opts || []).filter(function (o) { return o && o.k && o.name; });
  var ts = (targets || []).filter(function (id) { return !!findInv(id); });
  if (!os.length || !ts.length) return null;
  state.bcast = { id: uid(), at: Date.now(), note: String(note || "").trim(), opts: os, targets: ts, answers: {}, closed: 0 };
  var b = state.bcast;
  logShow("📢 守密人发起了检定广播：" + os.map(function (o) { return o.name; }).join("、") +
    " · " + ts.length + " 名调查员各选一项（" + ts.map(function (id) { return bcWho(b, id); }).join("、") + "）");
  save(); publishNow();
  return b;
}
/* 撤回 / 收场：PL 那边的弹窗与锁页随下一次快照消失 */
function bcClose(reason) {
  var b = state.bcast;
  if (!b || b.closed) return false;
  b.closed = 1;
  if (reason) logKp("📢 检定广播" + reason + "：" + bcSummary(b));
  save(); publishNow();
  return true;
}
function bcClear() {
  if (!state.bcast) return false;
  state.bcast = null; save(); publishNow();
  return true;
}
/* KP 收 PL 交上来的检定结果：只认这一次广播、只认这个人名下的卡、只认名单里的人，一人算一份 */
function bcPlEvent(from, p) {
  var b = state.bcast;
  if (!b || b.closed || !p || p.bId !== b.id) return false;
  var inv = p.invId ? findInv(p.invId) : null;
  if (!inv || inv.owner !== from) return false;
  if ((b.targets || []).indexOf(inv.id) < 0) return false;
  if (b.answers[inv.id]) return false;
  var o = (b.opts || []).filter(function (x) { return x.k === p.k; })[0];
  if (!o) return false;
  b.answers[inv.id] = { k: o.k, name: o.name, roll: Math.round(+p.roll || 0), target: clamp(Math.round(+p.target || 0), 1, 99),
    verdict: String(p.verdict || "").slice(0, 24), at: Date.now() };
  var full = bcFull(b);
  if (full) b.closed = 1;
  save();
  renderBroadcast();   /* 窗开着的时候进度就地往前跳一格，不用等下一次重画 */
  if (full) {
    logKp("📢 检定广播已全部交齐（" + bcDoneN(b) + "/" + (b.targets || []).length + "）：" + bcSummary(b));
    flashChip("检定广播收齐了", false);
    publishNow();
  }
  return true;
}
/* PL 端：这次广播还欠在我头上吗？弹窗和「不许切页」都只看这一个判断 */
function bcPending() {
  var b = BC_PUB;
  if (!b || b.closed) return null;
  var inv = plMainInv();
  if (!inv || (b.targets || []).indexOf(inv.id) < 0) return null;
  if ((b.answered || []).indexOf(inv.id) >= 0) return null;
  return b;
}
/* 中继或房间没了：这一轮广播没人能收，先把玩家从锁页里放出来——
   不然他会卡在弹窗上连「联机」页都打不开，没法自己退房。重连后快照会照原样再来一次。 */
function bcRelease() {
  if (!BC_PUB) return;
  BC_PUB = null;
  bcRenderPl();
}

/* ---------- KP 那一扇：常驻悬浮的工作窗（按住金色标题行拖，拽右下角改大小） ---------- */
var BC_UI_KEY = ls("bcast_ui_v1");
var BC_UI = { float: true, x: 0, y: 0, w: 0, h: 0 };
var BC_SEL = { t: {}, o: {}, note: "", q: "" };   /* 勾了谁 / 勾了哪些项目 / 备注 / 项目筛选 */
var BC_POOL = [], BC_ROWS = [];                   /* 画出来的两列：onclick 只传下标，技能名不进属性 */
var BC_POP = [];                                  /* 玩家弹窗上那几行 */
var BCPOP_UI_KEY = ls("bcast_pop_ui_v1");
var BCPOP = { float: false, x: 0, y: 0, w: 0, h: 0 };   /* 玩家那轮弹窗摆哪儿：拖过才记住，默认居中 */
/* 全体在场调查员能掷的项目并集：同一把键只留一份，谁卡上有没有由玩家那端自己核 */
function bcPool() {
  var seen = {}, out = [];
  roster().forEach(function (inv) {
    checkOptsFor(inv).forEach(function (o) { if (!seen[o.k]) { seen[o.k] = 1; out.push({ k: o.k, name: o.v }); } });
  });
  return out;
}
/* 人走了、卡改了：勾过的项和人都要跟着收掉，否则「开始广播」会发一份谁也接不到的单子 */
function bcPruneSel() {
  var ids = {}; roster().forEach(function (i) { ids[i.id] = 1; });
  Object.keys(BC_SEL.t).forEach(function (id) { if (!ids[id]) delete BC_SEL.t[id]; });
  var ok = {}; bcPool().forEach(function (o) { ok[o.k] = 1; });
  Object.keys(BC_SEL.o).forEach(function (k) { if (!ok[k]) delete BC_SEL.o[k]; });
}
/* 整块重画会把打字那栏的光标顶回头：画之前记住位置，画完原样还回去 */
function bcKeepFocus(paint) {
  var ae = document.activeElement, id = ae && ae.id, pos = null;
  if (id === "bcNote" || id === "bcSearch") { try { pos = ae.selectionStart; } catch (e) {} }
  paint();
  var el = id ? $(id) : null;
  if (el && el.focus) { try { el.focus(); if (pos != null) { el.selectionStart = pos; el.selectionEnd = pos; } } catch (e) {} }
}
function bcFormKp() {
  var list = roster();
  BC_ROWS = list;
  var pool = bcPool(), q = String(BC_SEL.q || "").trim().toLowerCase();
  var shown = q ? pool.filter(function (o) { return String(o.name).toLowerCase().indexOf(q) >= 0; }) : pool;
  BC_POOL = shown;
  var people = list.length ? list.map(function (i, idx) {
    var dv = derived(i);
    return '<div class="bc-row' + (BC_SEL.t[i.id] ? " on" : "") + '" onclick="app.bcSelInv(' + idx + ')">' +
      '<span class="bc-box"></span><span class="nm">' + esc(invLabel(i)) + "</span>" +
      '<span class="dim">HP ' + ((i.hp && i.hp.cur) || 0) + "/" + dv.hpMax + " · SAN " + ((i.san && i.san.cur) || 0) +
      " · 敏 " + (+((i.attributes || {}).dex) || 0) + "</span></div>";
  }).join("") : '<div class="dim" style="margin-bottom:6px">本团还没有调查员交上来：让他们在「调查员」页点「📤 提交本团上阵」。</div>';
  var opts = shown.length ? shown.map(function (o, idx) {
    return '<span class="chip' + (BC_SEL.o[o.k] ? " on" : "") + '" onclick="app.bcSelOpt(' + idx + ')">' + esc(o.name) + "</span>";
  }).join("") : '<span class="dim">没有匹配的项目。</span>';
  return '<h3>① 谁来掷 <span class="tag">已选 ' + Object.keys(BC_SEL.t).length + " / " + list.length + " 人</span></h3>" + people +
    '<h3>② 摊什么 <span class="tag">已选 ' + Object.keys(BC_SEL.o).length + " 项 · 每人挑其中一项</span></h3>" +
    '<div class="row tight" style="margin-bottom:8px"><input id="bcSearch" style="flex:1" placeholder="筛一下，如 侦查 / SAN / 幸运" value="' + esc(BC_SEL.q) + '" oninput="app.bcSearch(this.value)"></div>' +
    '<div class="chips">' + opts + "</div>" +
    '<h3>③ 说明（可选，写在玩家的弹窗与那条掷骰记录里）</h3>' +
    '<input id="bcNote" style="width:100%" placeholder="如：谁听到楼上的响动" value="' + esc(BC_SEL.note) + '" oninput="app.bcNote(this.value)">';
}
function bcProgKp(b, live) {
  var head = '<div class="hint" style="margin-top:0">项目：' + (b.opts || []).map(function (o) { return esc(o.name); }).join("、") +
    (b.note ? " · 说明：" + esc(b.note) : "") + " · " + (b.targets || []).length + " 人</div>";
  var rows = (b.targets || []).map(function (id) {
    var a = (b.answers || {})[id];
    return '<div class="bc-row static"><span class="nm">' + esc(bcWho(b, id)) + "</span>" +
      (a ? '<span class="dim">' + esc(a.name) + " 掷 " + a.roll + "/" + a.target + " " + esc(a.verdict || "") + '</span><span class="bc-ok">已交</span>'
         : '<span class="dim">在他自己那端挑一项点了就掷</span><span class="bc-wait">' + (live ? "还没掷" : "没交") + "</span>") + "</div>";
  }).join("");
  return head + rows;
}
function bcBarKp(b, live) {
  if (!b) return '<button class="sm" onclick="app.bcGo()">📢 开始广播</button>' +
    '<button class="sm ghost" onclick="app.bcAllInv()">全选</button>' +
    '<button class="sm ghost" onclick="app.bcNoInv()">不选人</button>' +
    '<button class="sm ghost" onclick="app.bcNoOpt()">清空项目</button>' +
    '<span class="dim">先选人再摊项；没开房间发不出去。</span>';
  if (live) return '<button class="sm ghost" onclick="app.bcRecall()">撤回广播</button>' +
    '<span class="dim">只等不催：谁没掷就一直挂着，他那边也切不了页。</span>';
  return '<button class="sm" onclick="app.bcAgain()">再来一次</button>' +
    '<button class="sm ghost" onclick="app.bcWipe()">清除记录</button>' +
    '<span class="dim">「再来一次」把刚才的人和项目原样填回去。</span>';
}
function bcRenderKp() {
  var body = $("bcBody"), bar = $("bcBar"), st = $("bcState"), entry = $("bcEntryHint");
  if (!body || !bar) return;
  bcPruneSel();
  var b = state.bcast, live = !!b && !b.closed, total = b ? (b.targets || []).length : 0, got = bcDoneN(b);
  if (st) st.textContent = !b ? "还没广播" : (live ? "广播中 · 已交 " + got + "/" + total
    : (bcFull(b) ? "已收齐 " + got + "/" + total : "已撤回 · 交了 " + got + "/" + total));
  bcKeepFocus(function () { body.innerHTML = b ? bcProgKp(b, live) : bcFormKp(); });
  bar.innerHTML = bcBarKp(b, live);
  if (entry) entry.innerHTML = !b
    ? "把几个检定项一次摊给在场的调查员：各人在自己那端挑一项，点一下就用<b>他卡上的数值</b>掷完，结果进共享对话，交齐了这边会响一下。"
    : (live ? "广播中：" + (b.opts || []).map(function (o) { return esc(o.name); }).join("、") +
        " · 已交 " + got + "/" + total + "（<b>点上面这扇窗看进度</b>）"
      : (bcFull(b) ? "上一轮已收齐：" + esc(bcSummary(b)) : "上一轮已撤回：交了 " + got + "/" + total + " · " + esc(bcSummary(b))));
  if (pnlOpen("bcWin")) pnlPlace($("bcWin"), BC_UI);
}
app.bcToggle = function (open) {
  var d = $("bcWin"); if (!d) return;
  var want = (open === undefined) ? !d.classList.contains("open") : !!open;
  if (want) {
    BC_UI.float = true; pnlPlace(d, BC_UI); d.classList.add("open");
    renderBroadcast(); pnlUiSave(BC_UI_KEY, BC_UI);
  } else d.classList.remove("open");
};
app.bcGrab = function (e) { return pnlGrab("bcWin", BC_UI, pnlOpen("bcWin"), BC_UI_KEY, e); };
function bindBc() {
  pnlUiLoad(BCPOP_UI_KEY, BCPOP);   /* 玩家那轮的弹窗：拖过才浮动，位置大小记到下次广播 */
  document.addEventListener("mouseup", function () { pnlResizeCheck("bcPop", BCPOP, pnlOpen("bcPop"), BCPOP_UI_KEY); });
  window.addEventListener("resize", function () { if (BCPOP.float) pnlPlace($("bcPop"), BCPOP); });
  var d = $("bcWin"); if (!d) return;
  BC_UI.float = true; pnlUiLoad(BC_UI_KEY, BC_UI); BC_UI.float = true;
  document.addEventListener("mouseup", function () { pnlResizeCheck("bcWin", BC_UI, pnlOpen("bcWin"), BC_UI_KEY); });
  window.addEventListener("resize", function () { if (pnlOpen("bcWin")) pnlPlace(d, BC_UI); });
}
app.bcSelInv = function (i) { var inv = BC_ROWS[i]; if (!inv) return; if (BC_SEL.t[inv.id]) delete BC_SEL.t[inv.id]; else BC_SEL.t[inv.id] = 1; renderBroadcast(); };
app.bcSelOpt = function (i) { var o = BC_POOL[i]; if (!o) return; if (BC_SEL.o[o.k]) delete BC_SEL.o[o.k]; else BC_SEL.o[o.k] = 1; renderBroadcast(); };
app.bcAllInv = function () { BC_ROWS.forEach(function (i) { BC_SEL.t[i.id] = 1; }); renderBroadcast(); };
app.bcNoInv = function () { BC_SEL.t = {}; renderBroadcast(); };
app.bcNoOpt = function () { BC_SEL.o = {}; renderBroadcast(); };
app.bcSearch = function (v) { BC_SEL.q = String(v || ""); renderBroadcast(); };
app.bcNote = function (v) { BC_SEL.note = String(v || ""); };
app.bcGo = function () {
  if (!NET.online) { flashChip("广播是给玩家收的：先在「联机」页把房间开起来", true); return; }
  var ts = Object.keys(BC_SEL.t), os = bcPool().filter(function (o) { return BC_SEL.o[o.k]; });
  if (!ts.length) { flashChip("先勾上至少一个调查员", true); return; }
  if (!os.length) { flashChip("至少选一个检定项目", true); return; }
  var b = bcStart(os, ts, BC_SEL.note);
  if (!b) { flashChip("发不出去：这些人或项目刚不在册了", true); bcClear(); renderBroadcast(); return; }
  BC_SEL.o = {}; BC_SEL.note = "";
  renderBroadcast(); flashChip("已广播给 " + b.targets.length + " 人");
};
app.bcRecall = function () { if (bcClose("被你撤回")) { renderBroadcast(); flashChip("已撤回这次广播：玩家那边解锁了"); } };
app.bcAgain = function () {
  var b = state.bcast; if (!b) return;
  BC_SEL.t = {}; b.targets.forEach(function (id) { BC_SEL.t[id] = 1; });
  BC_SEL.o = {}; b.opts.forEach(function (o) { BC_SEL.o[o.k] = 1; });
  BC_SEL.note = b.note || "";
  bcClear(); renderBroadcast();
};
app.bcWipe = function () { bcClear(); renderBroadcast(); flashChip("已清除这轮的记录"); };

/* ---------- PL 那一端：点击即掷的弹窗（不点不交，掷完就地收起） ---------- */
function bcRenderPl() {
  var mask = $("bcMask"), pop = $("bcPop");
  if (!mask || !pop) return;
  var b = bcPending();
  if (!b) { mask.classList.remove("open"); pop.classList.remove("open"); pop.innerHTML = ""; BC_POP = []; return; }
  var own = {};
  checkOptsFor(plMainInv()).forEach(function (o) { own[o.k] = o; });
  BC_POP = (b.opts || []).map(function (o) { return { k: o.k, name: o.name, num: own[o.k] ? own[o.k].num : null }; });
  var rows = BC_POP.map(function (o, i) {
    if (o.num == null) return '<div class="bc-opt none"><span>' + esc(o.name) + "</span><b>卡上没有</b></div>";
    return '<button class="bc-opt" onclick="app.bcRoll(' + i + ')"><span>' + esc(o.name) + "</span><b>" + o.num + "%</b></button>";
  }).join("");
  pop.innerHTML = '<div class="mod-hd" title="按住这里拖动；挪开后拽右下角可改大小，位置大小记到下次广播" onmousedown="return app.bcPopGrab(event)"><b>📢 检定广播</b><span class="dim">' + (b.targets || []).length +
    " 人 · 已交 " + (b.answered || []).length + ' 人</span></div><div id="bcPopBody">' +
    (b.note ? '<div class="hint" style="margin-top:0">' + esc(b.note) + "</div>" : "") +
    '<div class="dim" style="margin:0 0 9px;line-height:1.7">守密人摊了几项检定，挑一项点一下就掷——用的都是<b>你自己卡上的数值</b>。' +
    "掷完自动交回去，跑团记录里留下你那一条。没掷完切不了页，但右下角的「聊天」和「笔记」照常能用。</div>" + rows + "</div>";
  mask.classList.add("open"); pop.classList.add("open");
  bcPopApply();
}
/* 玩家那轮的弹窗：没拖过就按 CSS 居中；一拖就换成自由定位，之后能拽右下角改大小 */
function bcPopApply(){ pnlApply($("bcPop"), BCPOP); }
app.bcPopGrab = function (e) {
  var d = $("bcPop");
  if (!d || !pnlOpen("bcPop")) return;
  if (!BCPOP.float) { pnlSeedFromRect(d, BCPOP); BCPOP.float = true; pnlUiSave(BCPOP_UI_KEY, BCPOP); }
  bcPopApply();
  return pnlGrab("bcPop", BCPOP, pnlOpen("bcPop"), BCPOP_UI_KEY, e);
};
function bcSanExpr(id, def) { var el = $(id); var v = el ? String(el.value || "").trim() : ""; return v || def; }
app.bcRoll = function (i) {
  var b = bcPending(), o = BC_POP[i];
  if (!b || !o) return;
  var inv = plMainInv();
  if (!inv) { flashChip("先建卡并提交本团上阵，才接得住这轮广播", true); return; }
  if (o.num == null) { flashChip("「" + o.name + "」在你这张卡上没有数值", true); return; }
  var opt = { inv: inv, base: +o.num, label: o.name, desc: b.note || "", bp: "normal" };
  if (o.k === "__san") { opt.san = true; opt.sanSucc = bcSanExpr("dcSanSucc", "1"); opt.sanFail = bcSanExpr("dcSanFail", "1d6"); }
  var res = rollCheck(opt);
  if (!res) { flashChip("这一项没有可用的目标值", true); return; }
  /* 就地认交：不等那 1.5 秒的快照回来，免得连着点两下掷两条 */
  if ((BC_PUB.answered || []).indexOf(inv.id) < 0) BC_PUB.answered = (BC_PUB.answered || []).concat([inv.id]);
  netPost("/event", { room: NET.room, from: NET.id, type: "bcast",
    payload: { bId: b.id, invId: inv.id, k: o.k, roll: res.roll.val, target: res.target, verdict: res.j.label } }).catch(function () {});
  renderBroadcast();
  flashChip("已交：" + o.name + " " + res.roll.val + "/" + res.target + " " + res.j.label);
};

/* 两端各画各的：KP 画工作窗，玩家画弹窗 */
/* 观察者不接广播：这轮检定掷不到他头上，弹窗也不该拦住他的页 */
function renderBroadcast() {
  if (isKpSide()) { bcRenderKp(); return; }
  if (!canAct()) {
    var m = $("bcMask"), p = $("bcPop");
    if (m) m.classList.remove("open");
    if (p) { p.classList.remove("open"); p.innerHTML = ""; }
    BC_POP = [];
    return;
  }
  bcRenderPl();
}

/* ---- OOC side chat: real-time over the same room, never stored in state, never in the log ---- */
var CHAT_UI_KEY = ls("chat_ui_v1");
var CHAT = { ui: { float: false, x: 0, y: 0, w: 0, h: 0, dw: 0, defW: 340, defH: 420 } };
function pushChat(m) {
  if (!m || !m.id || NET.chatSeen[m.id]) return false;
  NET.chatSeen[m.id] = 1; NET.chat.push(m);
  if (NET.chat.length > 2000) NET.chat.splice(0, NET.chat.length - 2000);
  return true;
}
function chatBackfill() {
  NET.chat = []; NET.chatSeen = {};
  netGet("/poll?room=" + encodeURIComponent(NET.room) + "&since=0").then(function (r) {
    if (!r || !r.ok) return;
    (r.events || []).forEach(function (e) { if (e.type === "chat") pushChat(e.payload); });
    renderChat();
  }).catch(function () {});
}
function renderChat() {
  var box = $("chatBody"); if (!box) return;
  if (!box.__bound) { box.addEventListener("scroll", function () { box.__stick = (box.scrollHeight - box.scrollTop - box.clientHeight) < 48; }); box.__bound = 1; box.__stick = 1; }
  var atBottom = (box.scrollHeight - box.scrollTop - box.clientHeight) < 48;
  var meId = NET.id;
  box.innerHTML = NET.chat.length ? NET.chat.map(function (m) {
    var d = new Date(m.ts || 0);
    var tt = pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
    var wh = m.to ? ('<span class="whisper-tag">🔒 密语' + (m.toName ? " → " + esc(m.toName) : "") + "</span>") : "";
    return '<div class="chat-row ' + (m.from === meId ? "me" : "peer") + (m.to ? " whisper" : "") + '"><div class="chat-meta">' + wh + esc(m.name || chatNameDefault()) + " · " + roleTag(m.role) + (m.inv ? "（" + esc(m.inv) + "）" : "") + " · " + tt + "</div>" +
      '<div class="chat-bub">' + esc(m.text) + "</div></div>";
  }).join("") : '<span class="dim">还没有聊天。联机后可在此随时交流。</span>';
  if (atBottom || box.__stick) box.scrollTop = box.scrollHeight;
  var st = $("chatStatus");
  if (st) st.textContent = NET.online ? ("已联机 · " + NET.chat.length + " 条") : "未联机";
  var nmIn = $("chatName");
  if (nmIn && document.activeElement !== nmIn) {
    var stored = ""; try { stored = localStorage.getItem(LS_CHATNAME) || ""; } catch (e) {}
    nmIn.value = stored;
  }
  if (nmIn) nmIn.placeholder = "留空则显示「" + chatNameDefault() + "」";
}
app.chatToggle = function (force) {
  var d = $("chatDrawer"); if (!d) return;
  var open = (typeof force === "boolean") ? force : !d.classList.contains("open");
  if (open) {
    chatFloatApply();
    d.classList.add("open");
    if (!CHAT.ui.float) pnlEvictDocked("chatDrawer");   /* 抽屉形态才和团本原文 / 笔记抢同一个角 */
    syncCorner();
    renderChat(); var t = $("chatText"); if (t) setTimeout(function () { t.focus(); }, 30);
  }
  else { d.classList.remove("open"); syncCorner(); }
};
function chatFloatApply(){
  pnlApply($("chatDrawer"), CHAT.ui);
  pnlFloatSkin(!!CHAT.ui.float, $("chatFloatBtn"), $("chatHead"), $("chatToggle"), "聊天");
  syncCorner();
}
app.chatFloat = function () {
  var d = $("chatDrawer"); if (!d) return;
  pnlSeedFromRect(d, CHAT.ui);
  CHAT.ui.float = !CHAT.ui.float;
  if (CHAT.ui.float) d.classList.add("open"); else pnlEvictDocked("chatDrawer");
  chatFloatApply(); pnlUiSave(CHAT_UI_KEY, CHAT.ui);
  flashChip(CHAT.ui.float ? "聊天已变成悬浮窗：按住金色标题行拖动，拽右下角改大小" : "聊天已变回钉在右侧的抽屉");
};
app.chatGrab = function (e) { return pnlGrab("chatDrawer", CHAT.ui, pnlOpen("chatDrawer"), CHAT_UI_KEY, e); };
app.chatSend = function () {
  var ta = $("chatText"); if (!ta) return;
  var text = ta.value;
  if (!text || !text.trim()) return;
  if (!NET.online) { ui.tell("还没联机，聊天需要先在“联机”页连接房间。"); return; }
  var id = "c" + uid() + Math.floor(Math.random() * 1000);
  var whSel = $("chatWhisperTo");
  var whTo = (canAct() && whSel) ? whSel.value : "";
  var whName = (whTo && whSel && whSel.selectedIndex >= 0) ? whSel.options[whSel.selectedIndex].textContent : "";
  var payload = { id: id, from: NET.id, name: chatName(), inv: chatInvTag(), role: NET.role, text: text.trim(), ts: Date.now() };
  if (whTo) { payload.to = whTo; payload.toName = whName; }
  var evBody = { room: NET.room, from: NET.id, type: "chat", payload: payload };
  if (whTo) evBody.to = whTo;
  netPost("/event", evBody)
    .then(function (r) { if (r && r.ok) { pushChat(payload); ta.value = ""; renderChat(); } else { flashChip("聊天没发出去", true); } })
    .catch(function () { flashChip("聊天发送失败", true); });
};
function bindChat() {
  bindPanel("chatDrawer", CHAT.ui, function () { return true; }, CHAT_UI_KEY, chatFloatApply);
  var ta = $("chatText"), btn = $("chatSend"), nm = $("chatName");
  if (ta && !ta.__bound) { ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); app.chatSend(); } }); ta.__bound = 1; }
  if (btn && !btn.__bound) { btn.onclick = app.chatSend; btn.__bound = 1; }
  if (nm && !nm.__bound) {
    var persist = function () {
      var v = nm.value.trim();
      try { if (v) localStorage.setItem(LS_CHATNAME, v); else localStorage.removeItem(LS_CHATNAME); } catch (e) {}
      return v;
    };
    nm.addEventListener("input", persist);
    nm.addEventListener("change", function () { nm.value = persist(); });
    nm.__bound = 1;
  }
}
function handleEvent(e) {
  if (!e || e.from === NET.id) return;
  if (e.type === "pl") {
    /* PL 的上报只有 KP 收。玩家之间不直传：别人上阵的卡、别人的骰点与发言，都等 KP 折叠进快照后再下发，
       这样全场只有一条权威数据流（PL → KP → PL），KP 不在场时也不会出现两个玩家各拿一套状态。 */
    if (NET.role !== "kp") return;
    var p = e.payload || {};
    var a = upsertInvs(p.inv || [], {mode: "kp_receiving_pl"});
    var b = mergeLogById(p.log || []);
    var c = prunePlInvs(e.from, p.inv || []);
    if (a || b || c) { save(); renderAll(); renderNetPublic(); }
    if (NET.role === "kp") NET.dirty = true;   /* KP folds it into next snapshot */
  } else if (e.type === "chat") {
    if (pushChat(e.payload)) renderChat();
  } else if (e.type === "imgreq") {
    serveImgs((e.payload && e.payload.ids) || []);
  } else if (e.type === "imgdata") {
    var ip = e.payload || {};
    if (ip.id && ip.data && !imgGet(ip.id)) {
      imgPut(ip.id, ip.data); NET.lastImgScan = 0; bindImgs(document);
      if (typeof renderMapView === "function") renderMapView();
    }
  } else if (e.type === "mpping") {
    handleMapPingEvent(e.payload || {});
  } else if (e.type === "map_push") {
    if (NET.role === "kp") handleMapPushEvent(e.payload || {});
  } else if (e.type === "snapshot") {
    if (NET.role !== "kp") {
      /* 旁观入口是守密人那一端的开关决定的：他中途关掉，观察者就当场退出这个房间（旧版守密人不带这个字段，也算没开） */
      if (NET.role === "ob" && !(e.payload && e.payload.ob)) { obGateClosed(); return; }
      applySnap(e.payload && e.payload.view);
    }
  } else if (e.type === "kick") {
    if (NET.role !== "kp") plWasKicked(e.payload || {});
  } else if (e.type === "rebind") {
    if (NET.role !== "kp") plWasRebound(e.payload || {});
  } else if (e.type === "combat") {
    if (NET.role !== "kp") return;
    if (cbPlEvent(e.from, e.payload || {})) NET.dirty = true;
  } else if (e.type === "bcast") {
    if (NET.role !== "kp") return;
    if (bcPlEvent(e.from, e.payload || {})) NET.dirty = true;
  } else if (e.type === "audio") {
    handleAudioEvent(e.payload || {});
  }
}

function updateRoster(roster) {
  NET.roster = roster || {};
  renderWhisperTargets();
  var box = $("netRoster"); if (!box) return;
  var ids = Object.keys(roster || {});
  if (!ids.length) { box.innerHTML = '<span class="dim">暂无其他玩家在线</span>'; return; }
  var now = Date.now();
  box.innerHTML = ids.map(function (id) {
    var r = roster[id]; var live = (now - (r.ts || 0)) < 15000;
    var tag = roleTag(r.role);
    var who = "";
    var names = [];
    if (r.role !== "kp" && r.role !== "ob") {
      names = state.investigators.filter(function (i) { return i.owner === id; }).map(function (i) { return invPlain(i); });
      who = names.length ? "（在册 " + esc(names.slice(0, 3).join("、")) + (names.length > 3 ? "…共 " + names.length + " 张" : "") + "）" : "（还没提交调查员）";
    }
    return '<span class="chip">' + (live ? "\u25cf " : "\u25cb ") + esc(r.name || id) + " · " + tag + who + "</span>";
  }).join("");
}

function netStartStream() {
  netStopStream();
  if (typeof EventSource !== "function" || !NET.online) return;
  try {
    var qs = "room=" + encodeURIComponent(NET.room) + "&since=" + NET.seq +
      "&token=" + encodeURIComponent(NET.token || "") +
      "&id=" + encodeURIComponent(NET.id || "") +
      "&role=" + encodeURIComponent(NET.role || "");
    var es = new EventSource(netApi("/stream?" + qs));
    NET.es = es;
    es.onopen = function () {
      NET.sseOk = true;
      NET.lastOkAt = Date.now(); NET.staleWarned = false; NET.connFail = false;
      setNetStatus(roleTag(NET.role) + " 实时已连(SSE) · " + NET.room + " · seq " + NET.seq, true);
    };
    es.addEventListener("init", function (msg) {
      NET.lastOkAt = Date.now();
      try {
        var d = JSON.parse(msg.data || "{}");
        if (d.roster) updateRoster(d.roster);
        (d.events || []).forEach(function (ev) { if (ev.seq > NET.seq) NET.seq = ev.seq; handleEvent(ev); });
      } catch (e) {}
    });
    es.addEventListener("ev", function (msg) {
      NET.lastOkAt = Date.now(); NET.staleWarned = false;
      try {
        var d = JSON.parse(msg.data || "{}");
        if (d.roster) updateRoster(d.roster);
        if (d.event) {
          if (d.event.seq > NET.seq) NET.seq = d.event.seq;
          handleEvent(d.event);
        }
        if (NET.online && NET.role === "kp" && (NET.dirty || kpSig() !== NET.lastKpSig)) {
          NET.lastKpSig = kpSig(); publishSnapshot();
        }
        setNetStatus(roleTag(NET.role) + " 实时已连(SSE) · " + NET.room + " · seq " + NET.seq, true);
      } catch (e) {}
    });
    es.addEventListener("roster", function (msg) {
      NET.lastOkAt = Date.now();
      try { var d = JSON.parse(msg.data || "{}"); if (d.roster) updateRoster(d.roster); } catch (e) {}
    });
    es.onerror = function () {
      NET.sseOk = false;
    };
  } catch (e) { NET.sseOk = false; }
}
function netStopStream() {
  NET.sseOk = false;
  if (NET.es) { try { NET.es.close(); } catch (e) {} NET.es = null; }
}

function netTick() {
  if (!NET.online) return;
  netGet("/poll?room=" + encodeURIComponent(NET.room) + "&since=" + NET.seq)
    .then(function (r) {
      NET.lastOkAt = Date.now(); NET.staleWarned = false; NET.connFail = false;
      if (!r || !r.ok) { setNetStatus("房间不存在或已关闭", false); bcRelease(); return; }
      (r.events || []).forEach(function (e) { if (e.seq > NET.seq) NET.seq = e.seq; handleEvent(e); });
      if (!NET.online) return;
      updateRoster(r.roster);
      imgScanTick();
      if (NET.role === "kp") {
        if (NET.dirty || kpSig() !== NET.lastKpSig) { NET.lastKpSig = kpSig(); publishSnapshot(); }
      } else {
        if (plSig() !== NET.lastPlSig) { NET.lastPlSig = plSig(); publishPl(); }
      }
      setNetStatus(roleTag(NET.role) + (NET.sseOk ? " 实时已连(SSE)" : " 已联机") + " · 团本 " + NET.room + " · seq " + NET.seq, true);
    })
    .catch(function () { setNetStatus("连接中断，正在重试…", false); if (syncAgeSec() > SYNC_DOWN) bcRelease(); });
}
function netStartLoop() { netStopLoop(); chatBackfill(); netStartStream(); NET.timer = setInterval(netTick, NET.sseOk ? 3500 : NET.poll); }
function netStopLoop() { netStopStream(); if (NET.timer) { clearInterval(NET.timer); NET.timer = null; } }
/* 换房间或退房都要擦掉上一局留在本地的痕迹：场外聊天是房间的、公开即跳转排的那一次也是房间的 */
function netResetLocal() {
  clearTimeout(plShown.timer); plShown.timer = 0; plShown.deadAt = 0; plShown.last = "";
  NET.chat = []; NET.chatSeen = {};
  BC_PUB = null;   /* 上一个房间的检定广播不算数了：换房/退房就地解锁 */
  if (typeof app !== "undefined" && app.chatToggle) app.chatToggle(false);
}
/* 团本 ↔ 房间一一绑定：“联机”页的房间名／密码输入框永远反映当前这一本自己那一份 */
function syncNetInputs() {
  if (!CUR) return;
  var kp = $("netRoomKp"); if (kp) { kp.placeholder = CUR.name; kp.value = (CUR.net && CUR.net.room) || ""; }
  var pw = $("netPwKp"); if (pw) pw.value = (CUR.net && CUR.net.password) || "";
  var pl = $("netRoomPl"); if (pl) pl.placeholder = roomOf(CUR);
  var ob = $("netObKp"); if (ob) ob.checked = !!(state && state.obAllow);
}
/* 旁观闸门按团本各存一份：这一本开放，别的本照旧关着 */
app.netObToggle = function (on) {
  if (MODE !== "kp") return;
  state.obAllow = !!on; save();
  if (NET.online && NET.role === "kp") { NET.lastKpSig = ""; publishSnapshot(); }   /* 当场推一次，别让门外等的人多熬一轮轮询 */
  flashChip(on ? "已开放旁观：观察者现在能加入这个房间" : "已关闭旁观：正在旁观的那一位会当场退出房间");
};
/* ---- 把联机挪到另一个房间（切团本、改房间名都走这里）----
   先从旧房间的在线名单里摘掉自己，免得那边挂着一个“掉线的我”；旧房间的事件、快照、密码原样留在服务器上，切回来接着跑。 */
app.netRepoint = function (room) {
  var target = (room || "").trim() || (CUR ? CUR.name : "");
  if (!target) return Promise.resolve(false);
  if (NET.moving) { NET.wantRoom = target; return Promise.resolve(false); }   /* 上一挪还没落地：先记下要去哪儿，落地后按最新的目标比 */
  if (target === NET.room) return Promise.resolve(true);
  var from = NET.room, forSlug = CUR && CUR.slug;
  var pwIn = $(NET.role === "kp" ? "netPwKp" : "netPwPl");
  var pw = (pwIn && pwIn.value) || NET.pw || "";
  var join = NET.role === "kp"
    ? netPost("/create", { room: target, password: pw }).then(function () { return netPost("/join", { room: target, password: pw, id: NET.id, role: "kp", name: NET.name }); })
    : netPost("/join", { room: target, password: pw, id: NET.id, role: NET.role, name: NET.name });
  NET.moving = true;
  netPost("/leave", { room: from, id: NET.id }).catch(function () {});
  netStopLoop(); netResetLocal(); NET.online = false; NET.dirty = false;
  setNetStatus("正在切到房间 " + target + "…");
  return join.then(function (r) {
    if (!r || !r.ok) throw new Error(r && r.error === "wrong password" ? "房间密码不对" : (r && r.error === "no such room" ? "这个团本还没建房" : (r && r.error) || "没加上"));
    NET.room = target; NET.pw = pw; NET.token = r.token || ""; NET.seq = r.seq || 0; NET.online = true; NET.lastOkAt = Date.now(); NET.staleWarned = false; NET.connFail = false; primeSeen();
    var c = findCampBySlug(forSlug) || CUR;   /* 绑定只写回当初那次切换要去的那一本，中途又切过就交给下一趟 */
    ensureNet(c); c.net.room = target;
    if (NET.role === "kp") {
      c.net.password = pw; c.net.openedAt = Date.now(); writeCampaignIndex();
      NET.dirty = true; NET.lastKpSig = kpSig(); publishSnapshot(); netStartLoop();
      setNetStatus("KP 已挪到房间：" + target, true);
      ui.tell("联机已从房间「" + from + "」挪到「" + target + "」。\n还留在旧房间的玩家收不到你之后的下发——让他们改用「" + target + "」重新加入。旧房间的记录仍留在服务器上，切回去还在。", { title: "已挪到新房间", icon: "🚪" });
    } else {
      if (NET.role === "ob" && !(r.snapshot && r.snapshot.ob)) { obRefuse(r, "这一本的守密人没有开放旁观：请他在「联机」页勾上「允许观察者加入」，你再切回这一本重新加入。", "旁观没进来"); return false; }
      c.net.joinedAt = Date.now(); writeCampaignIndex();
      var v = r.snapshot && (r.snapshot.view || r.snapshot); if (v) applySnap(v);
      NET.lastPlSig = plSig(); publishPl(); updateRoster(r.roster); netStartLoop();
      setNetStatus(roleTag(NET.role) + " 已加入：" + target, true);
      flashChip("已挪到房间「" + target + "」");
    }
    return true;
  }).catch(function (e) {
    NET.connFail = true; setNetStatus("切到房间「" + target + "」没成功：" + e.message, false);
    flashChip("房间「" + target + "」没加上（" + e.message + "）：读的是本机缓存", true);
    return false;
  }).then(function (ok) {
    NET.moving = false;
    var w = NET.wantRoom; NET.wantRoom = "";
    if (w && w !== NET.room) return app.netRepoint(w);   /* 中途又切过一次团本：接着挪到最新那一本的房间 */
    return ok;
  });
};
/* 房间名就地可改，改的就是这一本绑定的房间：离线只写绑定，联机中改名要把人挪去新房间，所以先点头 */
app.netRoomKpChange = function () {
  if (!CUR || MODE !== "kp") return;   /* 这个输入框只在守密人端有用；NET.role 要联过网才有值，离线改名也得认 */
  var v = ($("netRoomKp") && $("netRoomKp").value || "").trim();
  var cur = (CUR.net && CUR.net.room) || "";
  if (v === cur) return;
  if (!NET.online) {
    ensureNet(CUR); CUR.net.room = v; writeCampaignIndex(); renderCampaignUI();
    if (NET.moving) NET.wantRoom = v || CUR.name;   /* 正挪房间时改名：这一本就奔新名字去 */
    flashChip(v ? ("这一本的房间名：" + v) : ("房间名跟随团本名：" + CUR.name));
    return;
  }
  ui.ask("把这一本的房间改名为「" + (v || CUR.name) + "」？", { title: "改房间名", icon: "🚪", ok: "改名并挪过去", danger: true,
    tip: "还留在旧房间的玩家收不到你之后的下发，要让他们改用新房间名重新加入。旧房间的记录留在服务器上，改回来还在。" }).then(function (yes) {
    if (!yes) { syncNetInputs(); return; }
    ensureNet(CUR); CUR.net.room = v; writeCampaignIndex(); renderCampaignUI();
    app.netRepoint(v || CUR.name);
  });
};

/* ---- connect / disconnect ---- */
app.netConnectKp = function () {
  NET.base = $("netBaseKp").value; NET.room = $("netRoomKp").value.trim() || (CUR ? CUR.name : "main");
  NET.pw = $("netPwKp").value; NET.name = $("netNameKp").value.trim() || "KP"; NET.role = "kp"; NET.id = netId();
  if (!NET.base.trim()) { ui.tell("请填写服务器地址，例如 http://192.168.x.x:7788"); return; }
  setNetStatus("正在建房…");
  netPost("/create", { room: NET.room, password: NET.pw })
    .then(function () { return netPost("/join", { room: NET.room, password: NET.pw, id: NET.id, role: "kp", name: NET.name }); })
    .then(function (r) {
      if (!r || !r.ok) { setNetStatus("加入失败：" + (r && r.error ? r.error : "未知"), false); return; }
      NET.token = r.token || ""; NET.seq = r.seq || 0; NET.online = true; NET.lastOkAt = Date.now(); NET.staleWarned = false; NET.connFail = false; primeSeen(); NET.dirty = true;
      ensureNet(CUR); CUR.net.room = NET.room; CUR.net.password = NET.pw; CUR.net.openedAt = Date.now(); writeCampaignIndex();   /* 团本↔房间一一绑定：房间名、密码、“开过房”都记在这一本上 */
      NET.lastKpSig = kpSig(); publishSnapshot(); netStartLoop();
      setNetStatus("KP 已建房：" + NET.room, true);
    })
    .catch(function (e) { NET.connFail = true; setNetStatus("连不上服务器：" + e.message, false); setSrvStatus(false, "建房时没连上，所以它多半没在跑——双击「启动守密人端.bat」再点“重试”。"); ui.tell("连不上本机服务器，它多半没在跑。\n双击包里的「启动守密人端.bat」重新拉起，或在“服务器状态”旁点“重试”。\n" + e.message); });
};
/* ---- 本机同步服务器的生命周期：启动脚本隐藏拉起，这里负责心跳、状态显示与关闭 ----
   服务器是独立进程（网页沙箱不能监听端口，也不能拉起进程），所以网页只能：
   每 8 秒 POST /alive 报个平安（顺带当探针刷新状态），关闭网页时 POST /shutdown 请它退出。
   /shutdown 默认留 12 秒宽限：刷新页面会立刻再报一次心跳，把关闭请求撤销掉；另开的标签页在 8 秒内也会补上心跳，只有真把网页全关了才收。 */
function srvBase() {
  var m = /:(\d{2,5})/.exec((NET.base || "").trim());
  return "http://127.0.0.1:" + (m ? m[1] : "7788");
}
function srvAutoOff() {
  try { return localStorage.getItem(LS_SRV_AUTO) !== "0"; } catch (e) { return true; }   /* 默认开：关网页即停服 */
}
app.netAutoOffToggle = function (on) {
  try { localStorage.setItem(LS_SRV_AUTO, on ? "1" : "0"); } catch (e) { }
  flashChip(on ? "关网页时会顺带关闭服务器" : "关网页后服务器继续挂在后台");
};
function setSrvStatus(on, extra) {
  var c = $("srvStatus"); if (!c) return;
  c.textContent = on ? "● 本机服务器运行中（端口 " + srvBase().split(":")[2] + "）" : "● 本机服务器未启动";
  c.style.borderColor = on ? "var(--ok)" : "var(--danger)";
  c.style.color = on ? "var(--ok)" : "#e9a99f";
  var t = $("srvTip");
  if (t) {
    if (window.cocDesktop) {
      t.innerHTML = on
        ? (extra || "桌面内置同步服务器运行中（已启用 SSE 实时推送与手机/平板浏览器直连），关闭应用时会自动保存并退出。")
        : (extra || "内置服务器未启动：端口可能被占用，请在上方更换端口并点击「换端口重启」。");
    } else {
      t.innerHTML = on
        ? (extra || "网页每 8 秒向它报一次平安；关掉这个网页它就会自动退出（刷新页面、或另开一个网页不会）。")
        : (extra || "双击包里的「启动守密人端.bat」把它起来，再点右边的“重试”。");
    }
  }
}
app.srvProbe = function () {
  if (MODE !== "kp") return;
  fetch(srvBase() + "/alive", { method: "POST", body: "{}", headers: { "Content-Type": "text/plain" } })
    .then(function (r) { return r.json(); })
    .then(function (d) { setSrvStatus(!!(d && d.ok)); })
    .catch(function () { setSrvStatus(false); });
};
app.netShutdownServer = function () {
  ui.ask("关闭本机同步服务器？", {
    title: "关闭服务器", icon: "🛑", ok: "关闭服务器",
    tip: "房间里的玩家会掉线；你的团本存档、日志和服务器端的房间数据都不受影响，下次跑团重新双击启动脚本即可。"
  }).then(function (yes) {
    if (!yes) return;
    fetch(srvBase() + "/shutdown", { method: "POST", body: '{"force":true}', headers: { "Content-Type": "text/plain" } })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.ok) {
          if (NET.online) app.netDisconnect();
          setSrvStatus(false, "已关闭。下次跑团前重新双击「启动守密人端.bat」。");
          ui.tell("本机服务器已关闭。你的存档都在浏览器本地，随时可以继续单机使用。");
        } else { ui.tell("服务器没有回应关闭请求：" + ((d && d.error) || "未知")); }
      })
      .catch(function () { setSrvStatus(false, "没连上服务器——它可能已经停了。"); ui.tell("没连上本机服务器，它可能已经停过了。"); });
  });
};
window.addEventListener("pagehide", function () {
  if (window.cocDesktop) return;
  if (MODE !== "kp" || !srvAutoOff()) return;
  try {
    fetch(srvBase() + "/shutdown", { method: "POST", body: '{"reason":"pagehide"}', keepalive: true });
  } catch (e) { /* 浏览器不允许时就算了，服务器端还有心跳看门狗兜底 */ }
});
/* ---- PL offline cache: map a joined room to a local campaign bucket ----
   Once PL receives the KP snapshot, everything (public locations/clues/npcs,
   shared history, other players' cards) is saved into a LOCAL campaign whose
   name equals the room. So even when the KP server is OFF, PL can reopen the
   page, pick that 团本, and read the cached history + explore info offline.
   PL's own NPC "已遇见"/笔记 already live in localStorage (coc_pl_enc_v1). */
function ensureCampaignForRoom(name) {
  name = (name || "").trim();
  if (!name) return;
  var c = findCampByName(name);
  if (!c) {
    c = ensureNet({ slug: uniqueSlug(name), name: name, updated: Date.now() });
    CAMPAIGNS.push(c);
    writeCampaignIndex();
  }
  /* 记一笔"这个团本你参加过、进的是哪个房间"，玩家端的团本列表靠它认出历史在哪一本里 */
  ensureNet(c); c.net.room = name; c.net.joinedAt = Date.now(); writeCampaignIndex();
  if (CUR && CUR.slug === c.slug) {
    if (!state || !state.investigators) { state = ensureCampaignState(c.slug); state.investigators.forEach(ensureCur); }
    return;
  }
  /* 换房间桶之前先把本机那张卡带上：一个团本一张，跟着人到哪个房间就在哪个房间用 */
  var carry = (state && state.investigators) ? state.investigators.filter(isOwnInv) : [];
  save();                 /* flush the bucket we are leaving */
  setCur(c.slug);         /* point local CUR at the room-named campaign */
  state = ensureCampaignState(c.slug);
  carry.forEach(function (inv) {
    if (!state.investigators.some(function (x) { return x.id === inv.id; })) state.investigators.push(inv);
  });
  if (carry.length && !state.myInvId) state.myInvId = carry[0].id;
  state.investigators.forEach(ensureCur);
  save();
  renderAll();
  flashChip("已切到本地团本：" + name + (carry.length ? "（带上你本机 " + carry.length + " 张调查员卡）" : ""));
}

app.netConnectPl = function () {
  var ob = MODE === "ob";
  NET.base = $("netBasePl").value; NET.room = $("netRoomPl").value.trim() || $("netSelPl").value;
  NET.pw = $("netPwPl").value; NET.name = $("netNamePl").value.trim() || (ob ? "观察者" : "PL"); NET.role = ob ? "ob" : "pl"; NET.id = netId();
  if (!NET.base.trim()) { ui.tell("请填写 KP 的服务器地址"); return; }
  if (!NET.room) { ui.tell("请选择或填写要加入的团本"); return; }
  setNetStatus(ob ? "正在申请旁观…" : "正在加入…");
  netPost("/join", { room: NET.room, password: NET.pw, id: NET.id, role: NET.role, name: NET.name })
    .then(function (r) {
      if (!r || !r.ok) { var m = r && r.error === "wrong password" ? "密码错误" : (r && r.error === "no such room" ? "该团本房间不存在（KP 还没建房？）" : "加入失败"); setNetStatus(m, false); ui.tell(m); return; }
      /* 旁观要守密人那一端点头：闸门没开（或他的包还没有这颗开关）就从在线名单里摘掉自己，不留在房里 */
      if (ob && !(r.snapshot && r.snapshot.ob)) { obRefuse(r, "这个房间没有开放旁观：请守密人在他的「联机」页勾上「允许观察者加入」，你再重新加入。", "旁观没进来"); return; }
      NET.token = r.token || ""; NET.seq = r.seq || 0; NET.online = true; NET.lastOkAt = Date.now(); NET.staleWarned = false; NET.connFail = false; primeSeen();
      ensureCampaignForRoom(NET.room);
      var v = r.snapshot && (r.snapshot.view || r.snapshot);
      if (v) applySnap(v);
      NET.lastPlSig = plSig(); publishPl(); updateRoster(r.roster); netStartLoop();
      setNetStatus(roleTag(NET.role) + " 已加入：" + NET.room, true);
    })
    .catch(function (e) { NET.connFail = true; setNetStatus("连不上服务器：" + e.message, false); ui.tell("连不上服务器，请向 KP 确认地址、端口 7788 与 Radmin 网络。\n" + e.message); });
};
/* 观察者被闸门挡在外面：把刚挂上去的名单条目摘干净，再告诉他下一步该谁动手 */
function obRefuse(r, msg, title) {
  if (r && r.ok) netPost("/leave", { room: NET.room, id: NET.id }).catch(function () {});
  NET.online = false; NET.seq = 0; netStopLoop();
  setNetStatus(msg, false);
  ui.tell(msg + "\n（房间里的跑团内容不受影响，你这边也没留下任何记录。）", { title: title, icon: "👁" });
}
/* 联机中守密人把闸门关了：正在旁观的那一位当场退出房间 */
function obGateClosed() {
  netPost("/leave", { room: NET.room, id: NET.id }).catch(function () {});
  app.netDisconnect();
  setNetStatus("守密人关闭了旁观入口", false);
  ui.tell("守密人把「允许观察者加入」关掉了，你已经离开这个房间。\n他重新打开后再点「加入房间」就还能接着旁观；你已经看到的内容仍留在本机这一本团本里。", { title: "旁观结束", icon: "👁" });
}
app.netDisconnect = function () {
  if (NET.online && NET.room) netPost("/leave", { room: NET.room, id: NET.id, token: NET.token }).catch(function () {});
  netResetLocal();
  NET.token = ""; NET.roster = {};
  NET.online = false; NET.lastOkAt = 0; NET.staleWarned = false; NET.connFail = false; netStopLoop(); NET.dirty = false; setNetStatus("已断开联机", false);
};
app.netPublishNow = function () {
  if (!NET.online) { ui.tell("还未联机"); return; }
  if (NET.role === "kp") { NET.lastKpSig = kpSig(); publishSnapshot(); }
  else { NET.lastPlSig = plSig(); publishPl(); }
  flashChip("已广播");
};
app.netLoadRooms = function () {
  var base = $("netBasePl").value;
  if (!base.trim()) { ui.tell("先填服务器地址"); return; }
  NET.base = base;
  netGet("/rooms").then(function (r) {
    var sel = $("netSelPl"); if (!sel) return;
    var list = (r && r.rooms) || [];
    sel.innerHTML = '<option value="">— 选择团本房间 —</option>' + list.map(function (x) {
      return '<option value="' + esc(x.room) + '">' + esc(x.room) + " (" + x.players + "人" + (x.hasPassword ? " · 🔒" : "") + ")</option>";
    }).join("");
    if (!list.length) flashChip("服务器上没有房间");
  }).catch(function (e) { ui.tell("连不上服务器：" + e.message); });
};
app.netPickRoom = function () { var s = $("netSelPl"); if (s && s.value) $("netRoomPl").value = s.value; };
app.netTogglePw = function () {
  var i = $("netPwKp"); if (!i) return;
  var show = i.type === "password"; i.type = show ? "text" : "password";
  var k = $("netPwKpEye"); if (k) k.textContent = show ? "隐藏" : "显示";
};

app.clearLocal = function () {
  ui.ask("清空【当前团本】的本地存档？", { title:"清空本地存档", icon:"⚠", ok:"清空", danger:true,
    tip:"调查员、剧本、日志和图片索引一起归零。清空前会自动在“日志·存档”的本机自动备份里留一份，后悔了到那儿点「回到这一版」就能拿回来（图片不在备份里）。联机实时数据不受影响。" }).then(function(yes){
    if (!yes) return;
    try {
      var kept = bkAuto(JSON.stringify(state), true);
      state = defaultState();
      state.investigators.forEach(ensureCur);
      save(); renderAll(); flashChip(kept ? "已清空，旧进度在本机自动备份里" : "已清空本团本地存档");
    } catch (e) { flashChip("清空失败", true); }
  });
};

/* read-only public feed for the online tab (revealed clues/locs + log tail) */
function renderNetPublic() {
  var sc = state.scenario || {};
  var locs = (sc.locations || []).filter(function (l) { return l.revealed; });
  var clues = (sc.clues || []).filter(function (c) { return c.revealed; });
  var elLoc = $("netLocCount"); if (elLoc) elLoc.textContent = locs.length;
  var elClue = $("netClueCount"); if (elClue) elClue.textContent = clues.length;
  var elInv = $("netInvCount"); if (elInv) elInv.textContent = isKpSide() ? roster().length : (canAct() ? onstageInvs().length : state.investigators.length);
  var box = $("netPublic");
  if (box) {
    var lines = state.log.filter(function (e) { return !e.priv; }).slice(0, 25).map(function (e) {
      var who = isSpeech(e) ? "[" + esc(e.byName || "?") + "] " : "";
      return '<div class="li ' + (e.kind || "note") + '"><span class="t">' + e.t + "</span>" + vtTag(e) + "<span>" + who + e.text + "</span></div>";
    }).join("");
    box.innerHTML = lines || '<span class="dim">还没有共享记录</span>';
  }
}

/* ---- 就地改名的名字框，悬浮要看到的是「你自己打进去的那串名字」，不是「NPC 名，可直接改」这种说明。
        名字一直在变，所以不写死在 title 里：鼠标移到框上那一刻，拿框里当下的 value 现拼成
        「NPC名：张三 · 可直接改」。名字长到框里显示不全时，这一条也就是完整名字。 ---- */
document.addEventListener("mouseover", function (e) {
  var el = e.target;
  while (el && el !== document.body) {
    if (el.getAttribute && el.hasAttribute("data-nametip")) {
      var nm = String(el.value || "").trim();
      var hint = el.getAttribute("data-nametip-hint");
      if (hint === null) hint = el.readOnly ? "" : " · 可直接改";
      el.title = el.getAttribute("data-nametip") + "：" + (nm || "还没起名") + hint;
      return;
    }
    el = el.parentElement;
  }
}, true);

/* ---- 省略号标签悬浮补全文：渲染处只留了前缀的已经自己带了 title，这里兜住那些文字全在 DOM 里、
         只是被宽度截断的标签（chip 胶囊、团本行、骰池名、模块文件行……）。
         碰到任何一层已经写了提示的就不再覆盖，免得把「点进去编辑这个地点」这类更具体的说明冲掉。 ---- */
document.addEventListener("mouseover", function (e) {
  var el = e.target;
  while (el && el !== document.body) {
    if (el.getAttribute && el.getAttribute("title") !== null) return;
    var cs = getComputedStyle(el);
    if (cs.textOverflow === "ellipsis" && cs.whiteSpace === "nowrap" && el.scrollWidth > el.clientWidth) {
      var t = (el.textContent || "").trim();
      if (t) el.title = t;
      return;
    }
    el = el.parentElement;
  }
});

/* ---- 单行输入框（就地改名的地点/线索/NPC/调查员名、房间名）浏览器不给滚动条：
        名字长过框宽时，鼠标停在框上滚滚轮就改成左右平移；已经滚到尽头就交还给页面，不影响正常翻页。
        点进去用方向键/End、或按住往边上拖选，浏览器自己也会把光标那段带出来。 ---- */
var PAN_INPUT_TYPES = { text: 1, search: 1, url: 1, tel: 1, email: 1, password: 1 };
document.addEventListener("wheel", function (e) {
  var el = e.target;
  if (!el || el.tagName !== "INPUT") return;
  if (!PAN_INPUT_TYPES[(el.type || "text").toLowerCase()]) return;
  var max = el.scrollWidth - el.clientWidth;
  if (max <= 1) return;
  var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (!d) return;
  var next = Math.max(0, Math.min(max, el.scrollLeft + d));
  /* 差不到一个像素就当到头了：scrollWidth 会向上取整，按整数值比会卡在末尾一直吃掉滚轮 */
  if (Math.abs(next - el.scrollLeft) < 1) return;
  el.scrollLeft = next;
  e.preventDefault();
}, { passive: false });

/* ---- 滚轮归属：点进哪一块，滚轮就只滚哪一块。
        长文本框／团本原文／笔记／聊天／跑团记录这些内层块，原先一滚到顶或底，滚动就顺着甩给整页，
        跑团界面跟着跳；指针稍微漂出框外也一样整页走人。
        现在点过的块会被认住：滚轮一直滚它，滚到尽头也不交给整页（框本来就能滚到底，没必要动页面）。
        要还回整页：点一下块外任意处（空白、按钮、卡片标题），或按 Esc。 ---- */
var WHEEL_LOCK = null;
var WHEEL_SKIP_TAGS = { INPUT: 1, SELECT: 1, BUTTON: 1, OPTION: 1 };
function wheelRoom(el, axis) {
  if (!el) return 0;
  return axis === "x" ? (el.scrollWidth || 0) - (el.clientWidth || 0) : (el.scrollHeight || 0) - (el.clientHeight || 0);
}
/* 能滚＝自己声明了 auto/scroll、此刻确实滚得动、而且当前可见（抽屉收了就不算） */
function wheelCan(el) {
  if (!el || !el.style || WHEEL_SKIP_TAGS[el.tagName]) return false;
  if (el === document.body || el === document.documentElement) return false;
  if (!el.getClientRects || !el.getClientRects().length) return false;
  var cs = null;
  try { cs = getComputedStyle(el); } catch (e) { return false; }
  if (!cs) return false;
  var scrollable = cs.overflowY === "auto" || cs.overflowY === "scroll" || cs.overflowX === "auto" || cs.overflowX === "scroll";
  return scrollable && (wheelRoom(el, "y") > 1 || wheelRoom(el, "x") > 1);
}
function wheelBoxFrom(node) {
  var el = node && (node.nodeType === 1 ? node : node.parentElement);
  while (el) {
    if (wheelCan(el)) return el;
    el = el.parentElement;
  }
  return null;
}
function wheelLock(el) {
  if (WHEEL_LOCK && WHEEL_LOCK !== el && WHEEL_LOCK.classList) WHEEL_LOCK.classList.remove("wheel-lock");
  WHEEL_LOCK = el || null;
  if (WHEEL_LOCK && WHEEL_LOCK.classList) WHEEL_LOCK.classList.add("wheel-lock");
}
document.addEventListener("mousedown", function (e) {
  wheelLock(wheelBoxFrom(e.target));   /* 点到滚不动的地方就是 null：滚动交还整页 */
});
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && WHEEL_LOCK) wheelLock(null);
});
document.addEventListener("wheel", function (e) {
  if (e.defaultPrevented) return;
  var box = wheelBoxFrom(e.target);
  if (!box) box = wheelCan(WHEEL_LOCK) ? WHEEL_LOCK : null;   /* 指针漂到框外：仍认住刚才点的那一块 */
  if (!box) return;
  if (box !== WHEEL_LOCK) wheelLock(box);                     /* 滚轮到别的块上，认指针底下这个 */
  var wantX = Math.abs(e.deltaX) > Math.abs(e.deltaY);
  var axis = (wantX ? ["x", "y"] : ["y", "x"]).filter(function (k) { return wheelRoom(box, k) > 1; })[0];
  if (!axis) return;                                          /* 这一块此刻滚不动了：交还整页 */
  e.preventDefault();                                         /* 有得滚就全给这一块，尽头也不漏给页面 */
  var unit = e.deltaMode === 1 ? 16 : (e.deltaMode === 2 ? (axis === "x" ? box.clientWidth : box.clientHeight) : 1);
  var raw = (axis === "x" ? e.deltaX : e.deltaY) || (axis === "x" ? e.deltaY : e.deltaX);
  var max = wheelRoom(box, axis);
  if (axis === "x") box.scrollLeft = Math.max(0, Math.min(max, (box.scrollLeft || 0) + raw * unit));
  else box.scrollTop = Math.max(0, Math.min(max, (box.scrollTop || 0) + raw * unit));
}, { passive: false });

/* ============================================================
   New v1.2 Features: Rule Mode, Opposed Roll, Weapons, Growth,
   Madness Helper, Targeted Clues/Whispers, Replay, LAN IP, Soundboard
   ============================================================ */
function ruleModeText(m) {
  if (m === "7e") return "CoC 7e 标准（01大成功，<50时96-100 / ≥50时100大失败）";
  if (m === "strict3") return "常见村规 (01-03 大成功 / 98-100 大失败)";
  return "简化村规 (01-05 大成功 / 95-100 大失败)";
}
function renderRuleMode() {
  var m = ruleMode();
  var hBtn = $("ruleHouseBtn"), s3Btn = $("ruleStrict3Btn"), sBtn = $("rule7eBtn"), note = $("ruleModeNote");
  if (hBtn) hBtn.classList.toggle("on", m === "house");
  if (s3Btn) s3Btn.classList.toggle("on", m === "strict3");
  if (sBtn) sBtn.classList.toggle("on", m === "7e");
  if (note) note.textContent = (isKpSide() ? "当前：" : "由 KP 设定：") + ruleModeText(m);
  renderHouseRulesPanel();
}
function renderHouseRulesPanel() {
  var badge = $("houseRulesBadge"), body = $("houseRulesBody");
  if (!badge || !body) return;
  var m = ruleMode();
  var hr = houseRules();
  var onItems = R.HOUSE_RULE_ITEMS.filter(function (it) { return !!hr[it.key]; });
  badge.textContent = (m === "7e" && !onItems.length) ? "标准 7e" : ("已开 " + onItems.length + " 项");

  if (!isKpSide()) {
    var pills = '<span class="tag">' + esc(m === "7e" ? "判级：7e 标准" : (m === "strict3" ? "判级：1-3 / 98-100" : "判级：1-5 / 95-100")) + '</span>' +
      onItems.map(function (it) { return '<span class="tag" style="border-color:rgba(200,162,75,0.55);color:var(--gold2)" title="' + esc(it.desc) + '">' + esc(it.name) + '</span>'; }).join("");
    body.innerHTML =
      '<div class="dim" style="font-size:12px">本团当前生效的村规（由 KP 统一开关并实时同步）：</div>' +
      '<div class="hr-pills">' + (pills || '<span class="dim">纯 CoC 7e 标准规则</span>') + '</div>' +
      (hr.customNote ? '<div class="dim" style="margin-top:8px;padding:6px 8px;border:1px dashed var(--line);border-radius:7px">📝 KP 补充：' + esc(hr.customNote) + '</div>' : '');
    return;
  }

  var rows = R.HOUSE_RULE_ITEMS.map(function (it) {
    var on = !!hr[it.key];
    return '<div class="hr-row' + (on ? ' on' : '') + '">' +
      '<div class="hr-meta"><b>' + esc(it.name) + '</b><small>' + esc(it.desc) + '</small></div>' +
      '<label class="switch" style="margin:0;flex-shrink:0"><input type="checkbox"' + (on ? ' checked' : '') + ' onchange="app.toggleHouseRule(\'' + it.key + '\', this.checked)"><span>' + (on ? '开' : '关') + '</span></label>' +
    '</div>';
  }).join("");

  body.innerHTML =
    '<div class="toolbar" style="margin-bottom:8px;gap:6px;flex-wrap:wrap">' +
      '<span class="dim">一键预设：</span>' +
      '<button type="button" class="sm ghost" onclick="app.applyHouseRulePreset(\'standard7e\')">📜 7e 原版</button>' +
      '<button type="button" class="sm ghost" onclick="app.applyHouseRulePreset(\'cn_common\')">🏮 常用中文村规</button>' +
      '<button type="button" class="sm ghost" onclick="app.applyHouseRulePreset(\'pulp\')">❤️ 纸浆防暴毙</button>' +
    '</div>' +
    '<div class="rule-bar" style="margin-bottom:8px">' +
      '<span class="dim">大成/大败：</span>' +
      '<span class="chip' + (m === "house" ? " on" : "") + '" onclick="app.setRuleMode(\'house\')">1-5 / 95-100</span>' +
      '<span class="chip' + (m === "strict3" ? " on" : "") + '" onclick="app.setRuleMode(\'strict3\')">1-3 / 98-100</span>' +
      '<span class="chip' + (m === "7e" ? " on" : "") + '" onclick="app.setRuleMode(\'7e\')">7e 标准</span>' +
    '</div>' +
    '<div class="hr-grid">' + rows + '</div>' +
    '<div style="margin-top:8px"><label>补充村规说明（可选，同步展示给全房玩家）</label>' +
      '<input value="' + esc(hr.customNote || "") + '" maxlength="160" placeholder="如：医学/急救允许互救、暗骰由 KP 决定是否告知…" onchange="app.setHouseRuleNote(this.value)">' +
    '</div>';
}
app.setRuleMode = function (mode) {
  if (!isKpSide()) { flashChip("判级规则由 KP 统一设定并同步全房间", true); return; }
  state.ruleMode = (mode === "7e" || mode === "strict3") ? mode : "house";
  logShow("⚖ 判级规则切换为：" + ruleModeText(state.ruleMode));
  save(); renderRuleMode(); renderPool(); publishNow();
};
app.toggleHouseRule = function (key, enabled) {
  if (!isKpSide()) { flashChip("村规开关仅 KP 可调整并同步全房", true); return; }
  var item = R.HOUSE_RULE_ITEMS.filter(function (it) { return it.key === key; })[0];
  if (!item) return;
  state.houseRules = R.normalizeHouseRules(state.houseRules);
  state.houseRules[key] = !!enabled;
  logShow("🏮 村规变更：" + item.name + " → " + (enabled ? "已开启" : "已关闭"));
  save(); renderRuleMode(); renderBurnUi(); renderChars(); renderSanPanel(); publishNow();
  flashChip(item.name + (enabled ? "：已开启" : "：已关闭"));
};
app.setHouseRuleNote = function (val) {
  if (!isKpSide()) return;
  state.houseRules = R.normalizeHouseRules(state.houseRules);
  state.houseRules.customNote = String(val || "").trim().slice(0, 160);
  save(); renderHouseRulesPanel(); publishNow();
};
app.applyHouseRulePreset = function (preset) {
  if (!isKpSide()) return;
  var note = (state.houseRules && state.houseRules.customNote) || "";
  if (preset === "standard7e") {
    state.ruleMode = "7e";
    state.houseRules = R.normalizeHouseRules({ burnSan: false, burnFumble: false, critZeroSan: false, growthOnFail: false, growthFloor1: false, pulpHp: false, luckRecover: false, customNote: note });
    logShow("📜 已切换为「CoC 7e 原版标准规则」（关闭全部村规）");
  } else if (preset === "pulp") {
    state.ruleMode = "house";
    state.houseRules = R.normalizeHouseRules({ burnSan: true, burnFumble: true, critZeroSan: true, growthOnFail: false, growthFloor1: true, pulpHp: true, luckRecover: true, customNote: note });
    logShow("❤️ 已切换为「纸浆防暴毙村规」（双倍体力 + 燃运宽松 + 成长保底）");
  } else {
    state.ruleMode = "house";
    state.houseRules = R.normalizeHouseRules({ burnSan: true, burnFumble: false, critZeroSan: true, growthOnFail: false, growthFloor1: true, pulpHp: false, luckRecover: true, customNote: note });
    logShow("🏮 已切换为「常用中文跑团村规」（1-5/95-100 + 燃运过SC + SC大成免掉 + 成长保底 + 幸运恢复）");
  }
  save(); renderAll(); publishNow();
};

/* ---- Opposed Roll ---- */
app.fillOppFromActive = function () {
  var inv = activeInv();
  var npc = isKpSide() ? dcCheckNpc() : null;
  if (inv) {
    if ($("oppNameA")) $("oppNameA").value = invPlain(inv);
    if ($("oppValA")) $("oppValA").value = +($("dcTarget") ? $("dcTarget").value : 50) || 50;
  }
  if (npc) {
    if ($("oppNameB")) $("oppNameB").value = npcPlain(npc);
    if ($("oppValB")) $("oppValB").value = +($("dcTarget") ? $("dcTarget").value : 50) || 50;
  }
  flashChip("已填入当前角色参考值");
};
app.rollOpposed = function () {
  if (!canAct()) { obBlock(); return; }
  var nameA = (($("oppNameA") || {}).value || "").trim() || "甲方";
  var nameB = (($("oppNameB") || {}).value || "").trim() || "乙方";
  var valA = clamp(+($("oppValA") || {}).value || 50, 1, 99);
  var valB = clamp(+($("oppValB") || {}).value || 50, 1, 99);
  var bpA = ($("oppBpA") || {}).value || "normal";
  var bpB = ($("oppBpB") || {}).value || "normal";
  var rA = rollPercentile(bpA), jA = judge(valA, rA.val);
  var rB = rollPercentile(bpB), jB = judge(valB, rB.val);
  var cmp = R.compareOpposed({ name: nameA, target: valA, j: jA }, { name: nameB, target: valB, j: jB });
  var summary = "⚔ 对抗检定：" + esc(nameA) + " " + rA.val + "/" + valA + "（" + jA.label + "） vs " +
    esc(nameB) + " " + rB.val + "/" + valB + "（" + jB.label + "） → " + esc(cmp.text);
  logAdd("dice", summary);
  if (window.COC_AUDIO && !window.COC_AUDIO.muted) window.COC_AUDIO.playBuiltin("dice");
  var out = $("oppOut");
  if (out) out.innerHTML = '<div class="opp-res"><div><b>' + esc(nameA) + '</b>：' + rA.val + '/' + valA + ' · ' + jA.label +
    '</div><div><b>' + esc(nameB) + '</b>：' + rB.val + '/' + valB + ' · ' + jB.label +
    '</div><div style="margin-top:4px;color:var(--gold2);font-weight:600">' + esc(cmp.text) + '</div></div>';
  save(); renderPool(); publishNow();
};

/* ---- Random 7e Investigator Generator ---- */
app.rollNewInvestigator = function () {
  if (!canCreateInv()) return;
  var gen = R.rollCoc7eAttributes();
  var a = gen.attributes;
  var preview = "力量 STR " + a.str + " · 体质 CON " + a.con + " · 体型 SIZ " + a.siz +
    "\n敏捷 DEX " + a.dex + " · 外貌 APP " + a.app + " · 智力 INT " + a.int +
    "\n意志 POW " + a.pow + " · 教育 EDU " + a.edu + " · 幸运 LUCK " + a.luck +
    "\n合计（不含运）：" + gen.sumNoLuck + " / 含运：" + gen.sumWithLuck;
  ui.input("随机生成的 CoC 7e 属性如下，输入姓名即可直接建卡：\n\n" + preview, {
    title: "🎲 随机车卡 (CoC 7e)", icon: "🎲", ok: "用这组属性建卡", cancel: "重掷 / 取消", value: "新调查员", placeholder: "调查员姓名"
  }).then(function (name) {
    if (name == null) return;
    var inv = newInvestigatorTemplate(name.trim() || "调查员");
    inv.attributes = Object.assign({}, a);
    inv.mov = R.calcMov(a.str, a.dex, a.siz, inv.age);
    inv.skills["闪避 (Dodge)"] = Math.floor(a.dex / 2);
    inv.skills["语言(母语)"] = a.edu;
    inv.owner = NET.id;
    state.investigators.push(inv); state.myInvId = inv.id; ensureCur(inv);
    state.active = inv.id;
    save(); renderAll();
    logShow("🎲 随机车卡创建调查员「" + esc(inv.name) + "」（总属性不含运 " + gen.sumNoLuck + "）");
    flashChip("已用随机 7e 属性建卡：" + inv.name);
  });
};

/* ---- Skill Growth & Interlude Growth Modal ---- */
app.toggleSkillGrowth = function (invId, skillName, on) {
  var inv = findInv(invId); if (!inv) return;
  inv.growth = inv.growth || {};
  if (on) inv.growth[skillName] = true; else delete inv.growth[skillName];
  save(); renderChars(); publishNow();
};
app.openGrowthModal = function () {
  var inv = isKpSide() ? activeInv() : (plMainInv() || activeInv());
  if (!inv) { flashChip("请先选择一名调查员", true); return; }
  var box = $("growthBody"); if (!box) return;
  var g = inv.growth || {};
  var keys = Object.keys(g).filter(function (k) { return g[k] && inv.skills && inv.skills[k] != null; });
  var hr = houseRules();
  var h = '<div class="dim" style="margin-bottom:10px">调查员：<b>' + invLabel(inv) + '</b> · 规则：掷 d100，若出目 &gt; 当前技能值（或 &ge;96），技能成长 <b>+1d10</b> 并自动清勾' + (hr.growthFloor1 ? '；<b>已开启未过保底 +1 村规</b>' : '') + '。</div>';
  if (hr.luckRecover) {
    h += '<div class="toolbar" style="margin-bottom:8px"><button class="sm ghost" onclick="app.runLuckRecovery(\'' + inv.id + '\')">🍀 幕间幸运恢复（当前 ' + ((inv.luck && inv.luck.cur) || 0) + '，&gt;当前则 +1d10）</button></div>';
  }
  if (!keys.length) {
    h += '<div class="empty">当前没有打了成长勾（✓）的技能。<br>技能检定成功时会自动打勾，也可在角色卡技能表左侧手动勾选。</div>';
  } else {
    h += '<div class="toolbar"><button onclick="app.runGrowthAll(\'' + inv.id + '\')">✨ 全部一键成长结算（' + keys.length + ' 项）</button>' +
      '<button class="ghost" onclick="app.clearAllGrowth(\'' + inv.id + '\')">清空成长勾</button></div>';
    h += keys.map(function (k) {
      return '<div class="growth-row"><span class="nm">' + esc(k) + '</span><span class="mono">当前 ' + inv.skills[k] + '%</span>' +
        '<button class="sm" onclick="app.runGrowthOne(\'' + inv.id + '\',\'' + esc(k) + '\')">掷成长</button></div>';
    }).join("");
  }
  box.innerHTML = h;
  $("growthModal").style.display = "flex";
};
app.closeGrowthModal = function () { var m = $("growthModal"); if (m) m.style.display = "none"; };
app.runLuckRecovery = function (invId) {
  if (!canAct()) { obBlock(); return; }
  if (!houseRules().luckRecover) { flashChip("当前本团未开启「幕间开放幸运恢复」村规", true); return; }
  var inv = findInv(invId); if (!inv) return;
  var res = R.rollLuckRecovery((inv.luck && inv.luck.cur) || 0);
  if (res.improved) inv.luck.cur = res.after;
  logAdd("dice", "🍀 " + invLabel(inv) + " 幕间幸运恢复 掷 " + res.check + "/" + res.before +
    (res.improved ? (" → 恢复 +" + res.gain + "（" + res.before + " → " + res.after + "）") : " → 未恢复"), null, null, inv.name);
  save(); renderAll(); publishNow(); app.openGrowthModal();
  flashChip(res.improved ? ("🍀 幸运恢复 +" + res.gain) : "幸运未恢复");
};
app.runGrowthOne = function (invId, skillName) {
  var inv = findInv(invId); if (!inv || inv.skills[skillName] == null) return;
  var gr = R.rollSkillGrowth(inv.skills[skillName], null, houseRules());
  if (gr.improved) inv.skills[skillName] = gr.after;
  if (inv.growth) delete inv.growth[skillName];
  logAdd("dice", invLabel(inv) + " 幕间成长 " + esc(skillName) + " 掷 " + gr.check + "/" + gr.before +
    (gr.floorBonus ? (" → 保底 +1（" + gr.before + " → " + gr.after + "）") : (gr.improved ? (" → 成功！+" + gr.gain + "（" + gr.before + " → " + gr.after + "）") : " → 未成长")), null, null, inv.name);
  save(); renderAll(); publishNow(); app.openGrowthModal();
  flashChip(skillName + (gr.floorBonus ? " 保底 +1" : (gr.improved ? (" 成长 +" + gr.gain) : " 未成长")));
};
app.runGrowthAll = function (invId) {
  var inv = findInv(invId); if (!inv) return;
  var g = inv.growth || {};
  var keys = Object.keys(g).filter(function (k) { return g[k] && inv.skills && inv.skills[k] != null; });
  if (!keys.length) return;
  var hr = houseRules();
  var lines = [];
  keys.forEach(function (k) {
    var gr = R.rollSkillGrowth(inv.skills[k], null, hr);
    if (gr.improved) inv.skills[k] = gr.after;
    delete g[k];
    lines.push(esc(k) + " " + gr.check + "/" + gr.before + (gr.floorBonus ? (" 保底+1→" + gr.after) : (gr.improved ? (" +" + gr.gain + "→" + gr.after) : " 未成长")));
  });
  logAdd("dice", "✨ " + invLabel(inv) + " 幕间成长汇总：" + lines.join("；"), null, null, inv.name);
  save(); renderAll(); publishNow(); app.openGrowthModal();
  flashChip("已完成 " + keys.length + " 项技能成长结算");
};
app.clearAllGrowth = function (invId) {
  var inv = findInv(invId); if (!inv) return;
  inv.growth = {}; save(); renderChars(); publishNow(); app.openGrowthModal();
};

/* ---- Custom Weapons on Investigator Sheet ---- */
app.addWeapon = function (invId) {
  var inv = findInv(invId); if (!inv) return;
  inv.weapons = Array.isArray(inv.weapons) ? inv.weapons : [];
  inv.weapons.push({ id: uid(), name: "新武器", expr: "1d6", dbMode: "none" });
  save(); renderChars(); renderDmgQuick(); publishNow();
};
app.updWeapon = function (invId, wid, field, val) {
  var inv = findInv(invId); if (!inv || !Array.isArray(inv.weapons)) return;
  var w = inv.weapons.filter(function (x) { return x.id === wid; })[0]; if (!w) return;
  w[field] = String(val || "").trim();
  save(); renderDmgQuick(); publishNow();
};
app.delWeapon = function (invId, wid) {
  var inv = findInv(invId); if (!inv || !Array.isArray(inv.weapons)) return;
  inv.weapons = inv.weapons.filter(function (x) { return x.id !== wid; });
  save(); renderChars(); renderDmgQuick(); publishNow();
};

/* ---- Daily SAN Reset & Madness Assistant Modal ---- */
app.resetDailySan = function () {
  if (!kpOnly("重置单日掉 SAN 计数")) return;
  var inv = activeInv(); if (!inv) return;
  inv.sanDayLoss = 0; inv.sanDayStart = inv.san.cur; inv.sanDayNum = curClockDay();
  logShow("🌅 已重置 " + invLabel(inv) + " 的单日掉 SAN 计数（基准 SAN=" + inv.sanDayStart + "）");
  save(); renderSanPanel(); publishNow();
};
var LAST_MADNESS = null;
app.openMadnessModal = function () {
  var inv = activeInv() || plMainInv();
  var box = $("madnessBody"); if (!box) return;
  var name = inv ? invLabel(inv) : "未选调查员";
  var intVal = inv ? derived(inv).idea : 50;
  var dayInfo = inv ? ("今日已掉 SAN：" + (+inv.sanDayLoss || 0) + " / 不定性阈值 " + Math.max(1, Math.floor((inv.sanDayStart != null ? inv.sanDayStart : inv.san.cur) / 5))) : "";
  var resHtml = LAST_MADNESS ? ('<div class="mad-box"><b>' + esc(LAST_MADNESS.title) + '</b><div style="margin-top:4px">' + esc(LAST_MADNESS.body) + '</div>' +
    (inv && LAST_MADNESS.tag ? '<div style="margin-top:8px"><button class="sm" onclick="app.madApplyPhobia()">写入角色卡「恐惧症/后遗症」并标记疯狂</button></div>' : '') + '</div>') : '';
  box.innerHTML =
    '<div class="dim" style="margin-bottom:10px">对象：<b>' + name + '</b>（灵感 INT ' + intVal + '%）' + (dayInfo ? " · " + dayInfo : "") + '</div>' +
    '<div class="toolbar">' +
      '<button onclick="app.madRollInt()">1. 掷智力 (INT) 判定临时疯狂</button>' +
      '<button class="ghost" onclick="app.madRollTable(\'realtime\')">2. 掷即时症状 (1d10)</button>' +
      '<button class="ghost" onclick="app.madRollTable(\'summary\')">掷总结症状 (1d10)</button>' +
    '</div>' +
    resHtml +
    '<div class="hint">规则提醒：单次掉 SAN &ge; 5 需掷 INT，<b>成功</b>反而代表理解了恐怖真相而陷入临时疯狂；单日累计掉 SAN &ge; 初始 1/5 则直接陷入不定性疯狂。</div>';
  $("madnessModal").style.display = "flex";
};
app.closeMadnessModal = function () { var m = $("madnessModal"); if (m) m.style.display = "none"; };
app.madRollInt = function () {
  var inv = activeInv() || plMainInv(); if (!inv) return;
  var intVal = derived(inv).idea;
  var r = rollPercentile("normal"), j = judge(intVal, r.val);
  var pass = j.rank >= 2;
  LAST_MADNESS = {
    title: "智力判定：" + r.val + "/" + intVal + " · " + j.label,
    body: pass ? "理解了恐怖真相！触发【临时疯狂】，请点击上方「2. 掷即时症状 (1d10)」。" : "大脑自动压抑了恐惧，未陷入临时疯狂。",
    tag: ""
  };
  logAdd("san", invLabel(inv) + " 疯狂智力检定 " + r.val + "/" + intVal + "（" + j.label + "）→ " + (pass ? "触发临时疯狂！" : "幸免于临时疯狂"));
  save(); renderPool(); publishNow(); app.openMadnessModal();
};
app.madRollTable = function (kind) {
  var inv = activeInv() || plMainInv();
  var m = R.rollMadness(kind);
  var head = (m.kind === "summary" ? "总结疯狂" : "即时疯狂") + " [1d10=" + m.roll + "] " + m.name + "（持续 " + m.duration + " " + m.durationUnit + "）";
  var body = m.desc + (m.extra ? " " + m.extra : "");
  LAST_MADNESS = { title: head, body: body, tag: m.name + (m.extra ? "（" + m.extra + "）" : "") };
  logAdd("san", (inv ? invLabel(inv) + " " : "") + head + "：" + body);
  save(); renderPool(); publishNow(); app.openMadnessModal();
};
app.madApplyPhobia = function () {
  var inv = activeInv() || plMainInv();
  if (!inv || !LAST_MADNESS || !LAST_MADNESS.tag) return;
  inv.phobias = (inv.phobias ? inv.phobias + "\n" : "") + LAST_MADNESS.tag;
  inv.status.tempInsane = true;
  save(); renderChars(); renderSanPanel(); publishNow();
  flashChip("已写入恐惧症/疯狂后遗症并标记临时疯狂");
};

/* ---- Targeted Clue & Location Visibility (Secret Handouts) ---- */
app.toggleTargetVis = function (kind, itemId, ownerId) {
  if (!isKpSide() || !ownerId) return;
  var arr = kind === "clue" ? (state.scenario.clues || []) : (state.scenario.locations || []);
  var item = findIn(arr, itemId); if (!item) return;
  item.visibleTo = Array.isArray(item.visibleTo) ? item.visibleTo.slice() : [];
  var idx = item.visibleTo.indexOf(ownerId);
  if (idx >= 0) item.visibleTo.splice(idx, 1);
  else {
    item.visibleTo.push(ownerId);
    item.revealed = false;
    item.pubAt = Date.now();
  }
  save();
  if (kind === "clue") renderClues(); else renderLocations();
  publishNow();
  flashChip(item.visibleTo.length ? ("已设定向可见（仅 " + item.visibleTo.length + " 名调查员可见）") : "已取消定向可见（恢复机密）");
};
app.clearTargetVis = function (kind, itemId) {
  if (!isKpSide()) return;
  var arr = kind === "clue" ? (state.scenario.clues || []) : (state.scenario.locations || []);
  var item = findIn(arr, itemId); if (!item) return;
  var wasRev = !!item.revealed;
  item.visibleTo = [];
  item.revealed = true;
  item.pubAt = Date.now();
  save();
  if (kind === "clue") renderClues(); else renderLocations();
  publishNow();
  flashChip("已切换为全员公开");
  if (!wasRev) {
    var t = kind === "clue" ? "c" : "l";
    kpPromptCascadeForRevealed([{ t: t, id: itemId, ctxLocId: t === "l" ? itemId : null }], {
      sourceLabel: (t === "c" ? "线索：" : "地点：") + (item.name || item.title || "当前条目"),
      ctxLocId: t === "l" ? itemId : null
    });
  }
};

/* ---- Whisper Target Selectors (Play Talk & OOC Chat) ---- */
function renderWhisperTargets() {
  var targets = [];
  if (isKpSide()) {
    var seen = {};
    roster().forEach(function (inv) {
      if (inv.owner && !seen[inv.owner]) {
        seen[inv.owner] = 1;
        targets.push({ id: inv.owner, label: invPlain(inv) });
      }
    });
    Object.keys(NET.roster || {}).forEach(function (id) {
      var r = NET.roster[id];
      if (r && r.role === "pl" && !seen[id]) {
        seen[id] = 1;
        targets.push({ id: id, label: (r.name || id) + " (PL)" });
      }
    });
  } else if (canAct()) {
    var kpId = "";
    Object.keys(NET.roster || {}).forEach(function (id) { if (NET.roster[id] && NET.roster[id].role === "kp") kpId = id; });
    targets.push({ id: kpId || "__kp", label: "守密人 KP" });
  }
  ["nlWhisper", "chatWhisperTo"].forEach(function (selId) {
    var sel = $(selId); if (!sel) return;
    var keep = sel.value;
    var defLabel = selId === "nlWhisper" ? "全体公开" : "全体（公开场外）";
    sel.innerHTML = '<option value="">' + defLabel + "</option>" +
      targets.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.label) + "</option>"; }).join("");
    if (keep && targets.some(function (t) { return t.id === keep; })) sel.value = keep;
  });
}

/* ---- Rich Replay Export (HTML & Markdown) ---- */
app.exportReplayHtml = function () {
  if (!window.COC_REPLAY) return;
  var includePriv = !!($("replayPrivSw") && $("replayPrivSw").checked);
  var html = window.COC_REPLAY.buildHtml({
    title: (state.scenario && state.scenario.title) || (CUR && CUR.name) || "跑团战报",
    logs: state.log || [],
    includePriv: includePriv,
    includeImgs: true,
    vtLabel: vtLabel,
    isSpeech: isSpeech,
    getImg: imgGet,
    investigators: roster()
  });
  download("coc-replay-" + stamp() + ".html", html);
  flashChip("已导出 HTML 精美战报");
};
app.exportReplayMd = function () {
  if (!window.COC_REPLAY) return;
  var includePriv = !!($("replayPrivSw") && $("replayPrivSw").checked);
  var md = window.COC_REPLAY.buildMarkdown({
    title: (state.scenario && state.scenario.title) || (CUR && CUR.name) || "跑团战报",
    logs: state.log || [],
    includePriv: includePriv,
    vtLabel: vtLabel,
    isSpeech: isSpeech,
    investigators: roster()
  });
  download("coc-replay-" + stamp() + ".md", md);
  flashChip("已导出 Markdown 战报");
};

/* ---- Desktop LAN IP Auto-Detect & Port Restart ---- */
app.refreshDesktopNetInfo = function () {
  if (!window.cocDesktop || !window.cocDesktop.netInfo) return;
  window.cocDesktop.netInfo().then(function (info) {
    if (!info) return;
    var pIn = $("desktopPortIn"); if (pIn && info.port) pIn.value = info.port;
    var baseKp = $("netBaseKp");
    if (baseKp && info.port) baseKp.value = "http://localhost:" + info.port;
    var box = $("netLanBox"), list = $("netLanList");
    if (!box || !list) return;
    var addrs = info.addresses || [];
    if (!addrs.length) { box.style.display = "none"; return; }
    box.style.display = "";
    list.innerHTML = addrs.map(function (a) {
      return '<span class="net-ip-chip" onclick="app.copyLanUrl(\'' + esc(a.url) + '\')" title="点击复制：桌面版直接填此地址，手机/平板浏览器打开此地址即可免安装进房">' +
        '<span class="kind">' + esc(a.kind) + '</span><span class="mono">' + esc(a.url) + '</span> 📋</span>';
    }).join("") + '<div class="dim" style="width:100%;margin-top:2px">📱 手机 / 平板 / 电脑浏览器无需安装客户端：同一局域网或 Radmin 下直接访问上方地址，即可选择 PL / OB 进房！</div>';
  }).catch(function () {});
};
app.copyLanUrl = function (url) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(function () { flashChip("已复制连接地址：" + url); })
      .catch(function () { ui.tell("连接地址：\n" + url, { title: "复制连接地址", icon: "🌐" }); });
  } else {
    ui.tell("连接地址：\n" + url, { title: "复制连接地址", icon: "🌐" });
  }
};
app.restartDesktopServer = function () {
  if (!window.cocDesktop || !window.cocDesktop.restartServer) return;
  var p = parseInt(($("desktopPortIn") || {}).value, 10);
  if (!p || p < 1024 || p > 65535) { flashChip("端口需在 1024 ~ 65535 之间", true); return; }
  if (NET.online) app.netDisconnect();
  flashChip("正在以端口 " + p + " 重启内置服务器…");
  window.cocDesktop.restartServer(p).then(function (res) {
    if (res && res.ok) {
      if ($("netBaseKp")) $("netBaseKp").value = "http://localhost:" + res.port;
      app.refreshDesktopNetInfo();
      app.srvProbe();
      flashChip("服务器已在端口 " + res.port + " 启动");
    } else {
      ui.tell("重启失败：" + ((res && res.error) || "端口可能已被占用"), { title: "重启服务器失败", icon: "⚠" });
    }
  }).catch(function (e) { ui.tell("重启失败：" + e.message); });
};

/* ---- Soundboard & BGM Sync Panel ---- */
var AUDIO_UI_KEY = ls("audio_ui_v1");
var AUDIO_UI = { float: false, x: 0, y: 0, w: 0, h: 0, dw: 0, defW: 360, defH: 460 };
function bindAudio() {
  bindPanel("audioDrawer", AUDIO_UI, function () { return true; }, AUDIO_UI_KEY, audioFloatApply);
  if (window.COC_AUDIO) window.COC_AUDIO.onChange(renderAudioUi);
  renderAudioUi();
}
function audioFloatApply() {
  pnlApply($("audioDrawer"), AUDIO_UI);
  pnlFloatSkin(!!AUDIO_UI.float, $("audioFloatBtn"), $("audioHead"), $("audioX"), "🎵 音效");
  syncCorner();
}
app.audioToggle = function (force) {
  var d = $("audioDrawer"); if (!d) return;
  var open = (typeof force === "boolean") ? force : !d.classList.contains("open");
  if (open) { audioFloatApply(); d.classList.add("open"); renderAudioUi(); }
  else d.classList.remove("open");
  syncCorner();
};
app.audioFloat = function () {
  var d = $("audioDrawer"); if (!d) return;
  pnlSeedFromRect(d, AUDIO_UI);
  AUDIO_UI.float = !AUDIO_UI.float;
  if (AUDIO_UI.float) d.classList.add("open");
  audioFloatApply(); pnlUiSave(AUDIO_UI_KEY, AUDIO_UI);
};
app.audioGrab = function (e) { return pnlGrab("audioDrawer", AUDIO_UI, pnlOpen("audioDrawer"), AUDIO_UI_KEY, e); };
app.audioMuteToggle = function () {
  if (!window.COC_AUDIO) return;
  window.COC_AUDIO.setMute(!window.COC_AUDIO.muted);
};
app.audioSetVol = function (v) {
  if (!window.COC_AUDIO) return;
  window.COC_AUDIO.setVolume((+v || 0) / 100);
};
function sendAudioEvent(payload) {
  if (!NET.online || NET.role !== "kp") return;
  netPost("/event", { room: NET.room, from: NET.id, type: "audio", payload: payload }).catch(function () {});
}
function handleAudioEvent(p) {
  if (!window.COC_AUDIO || !p) return;
  if (p.act === "stop") { window.COC_AUDIO.stopBgm(); return; }
  if (p.act === "builtin" && p.id) { window.COC_AUDIO.playBuiltin(p.id); return; }
  if (p.act === "track" && p.id && NET.base) {
    var url = netApi("/audio/" + encodeURIComponent(p.id) + "?token=" + encodeURIComponent(NET.token || "") + "&id=" + encodeURIComponent(NET.id || "") + "&role=" + encodeURIComponent(NET.role || ""));
    window.COC_AUDIO.playUrl(p.id, p.name || "BGM", url, p.loop !== false);
  }
}
app.audioPlaySfx = function (id) {
  if (!window.COC_AUDIO) return;
  window.COC_AUDIO.playBuiltin(id);
  if (isKpSide()) sendAudioEvent({ act: "builtin", id: id });
};
app.audioStop = function () {
  if (!window.COC_AUDIO) return;
  window.COC_AUDIO.stopBgm();
  if (isKpSide()) sendAudioEvent({ act: "stop" });
};
app.audioAddFiles = function () {
  if (!isKpSide()) return;
  if (!window.cocDesktop || !window.cocDesktop.openAudio) { flashChip("导入本地音频需在桌面版使用", true); return; }
  window.cocDesktop.openAudio().then(function (list) {
    if (!list || !list.length) return;
    var cur = window.COC_AUDIO.tracks.slice();
    list.forEach(function (f) {
      cur.push({ id: "au_" + uid(), name: f.name, mime: f.mime, size: f.size, data: f.data, uploaded: false });
    });
    window.COC_AUDIO.tracks = cur;
    flashChip("已添加 " + list.length + " 首本地音轨");
  }).catch(function (e) { flashChip("读取音频失败：" + e.message, true); });
};
app.audioPlayTrack = function (id) {
  if (!isKpSide() || !window.COC_AUDIO) return;
  var tr = window.COC_AUDIO.tracks.filter(function (x) { return x.id === id; })[0]; if (!tr) return;
  var playLocal = function () {
    var url = "data:" + tr.mime + ";base64," + tr.data;
    window.COC_AUDIO.playUrl(tr.id, tr.name, url, true);
  };
  if (NET.online && NET.role === "kp") {
    var upload = tr.uploaded
      ? Promise.resolve({ ok: true, id: tr.id })
      : netPost("/audio", { room: NET.room, from: NET.id, id: tr.id, name: tr.name, mime: tr.mime, data: tr.data });
    upload.then(function (r) {
      if (r && r.ok) {
        tr.uploaded = true;
        var streamUrl = netApi("/audio/" + encodeURIComponent(tr.id) + "?token=" + encodeURIComponent(NET.token || "") + "&id=" + encodeURIComponent(NET.id || "") + "&role=kp");
        window.COC_AUDIO.playUrl(tr.id, tr.name, streamUrl, true);
        sendAudioEvent({ act: "track", id: tr.id, name: tr.name, loop: true });
        flashChip("正在全房同步播放：" + tr.name);
      } else playLocal();
    }).catch(playLocal);
  } else {
    playLocal();
  }
};
function renderAudioUi() {
  var au = window.COC_AUDIO; if (!au) return;
  var st = $("audioState"), btn = $("audioMuteBtn"), ln = $("audioLauncher"), body = $("audioBody");
  if (st) st.textContent = au.currentBgm.playing ? ("▶ " + au.currentBgm.name) : "待机";
  if (btn) btn.textContent = au.muted ? "🔇 已静音" : "🔊 声音开启";
  if (ln) {
    ln.classList.toggle("playing", !!au.currentBgm.playing);
    ln.textContent = au.currentBgm.playing ? "🎵 播放中" : "🎵 音效";
  }
  if (!body) return;
  if (!isKpSide()) {
    body.innerHTML =
      '<div class="dim" style="line-height:1.7">当前状态：<b>' + (au.currentBgm.playing ? ("正在播放《" + esc(au.currentBgm.name) + "》") : "暂无背景音") + '</b><br>' +
      'KP 播放氛围音效或 BGM 时，你这边会自动同步；你可以随时在上方独立调节本机音量或静音，不影响其他人。</div>' +
      (au.currentBgm.playing ? '<div style="margin-top:10px"><button class="sm ghost" onclick="window.COC_AUDIO.stopBgm()">仅在本机停止当前 BGM</button></div>' : '');
    return;
  }
  var sfxHtml = au.BUILTIN_SFX.map(function (s) {
    return '<button class="sm ghost" onclick="app.audioPlaySfx(\'' + s.id + '\')">' + s.label + "</button>";
  }).join("");
  var trHtml = au.tracks.length ? au.tracks.map(function (t) {
    return '<div class="track-row"><span class="nm" title="' + esc(t.name) + '">' + esc(t.name) + '</span>' +
      '<button class="sm" onclick="app.audioPlayTrack(\'' + t.id + '\')">▶ 播放</button></div>';
  }).join("") : '<div class="dim">还没有导入本地音频。点下方按钮选 MP3 / WAV / OGG，联机时自动通过局域网同步给 PL / OB。</div>';
  body.innerHTML =
    '<div class="toolbar" style="margin-bottom:8px"><span class="dim">内置合成音效（全房同步）</span><div class="spacer"></div>' +
    '<button class="sm danger ghost" onclick="app.audioStop()">■ 停止全部循环</button></div>' +
    '<div class="sfx-grid">' + sfxHtml + '</div>' +
    '<div class="toolbar" style="margin-bottom:8px"><span class="dim">本地 BGM / 音效</span><div class="spacer"></div>' +
    '<button class="sm" onclick="app.audioAddFiles()">+ 导入音频</button></div>' +
    trHtml;
}

/* ============================================================
   Map & Scene Pinboard Controller (大地图 · 场景定位画布)
   - Dual-layer LAN sync: static base map (via COC_MEDIA + imgdata) + lightweight JSON overlay
   - Linked directly to state.scenario.locations hierarchy (大地图 ↔ 场景内部图)
   - KP edits variable elements, Fog of War, Spotlight Ping; PL/OB get zero-extension read-only canvas
   ============================================================ */
var MAP_UI = { locId: null, tool: "select", board: null, selectedPinId: null, hoverPinId: null, parentStack: [] };

/* PL-only private map-pin jump references: stored strictly in local ENC_KEY (never sent over network, only visible to this PL) */
function plPinRefsKey(locId, pinId) {
  var slug = (typeof CUR !== "undefined" && CUR && CUR.slug) ? CUR.slug : "_default";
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
  var sc = state.scenario || {};
  var list = sc.locations || [];
  if (isKpSide()) return list;
  return list.filter(function (l) { return !!(l && l.map && l.map.imgId); });
}

function mapFindLoc(id) {
  if (!id) return null;
  var sc = state.scenario || {};
  return findIn(sc.locations || [], id);
}

function mapEnsureSelection() {
  var locs = mapVisibleLocations();
  if (MAP_UI.locId && locs.some(function (l) { return l.id === MAP_UI.locId; })) return mapFindLoc(MAP_UI.locId);
  var sc = state.scenario || {};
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
  var sc = state.scenario || {};
  if (isKpSide()) {
    var revLoc = {};
    (sc.locations || []).forEach(function (l) { if (l.revealed) revLoc[l.id] = 1; });
    if (p.kind === "pc") {
      var inv = p.refId ? findInv(p.refId) : null;
      return {
        text: p.label || (inv ? invPlain(inv) : "调查员"),
        hidden: !!p.hidden,
        dead: !!(inv && inv.status && inv.status.dead)
      };
    }
    if (p.kind === "npc") {
      var n = p.refId ? findIn(sc.npcs || [], p.refId) : null;
      var pubNpc = !!(n && (n.appear || []).some(function (a) { return a.visible && revLoc[a.loc]; }));
      return {
        text: p.label || (n ? ((n.name || "NPC") + npcHtag(n)) : "NPC"),
        hidden: !!p.hidden || !pubNpc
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
    return {
      text: p.label || p.liveName || (pi ? invPlain(pi) : "调查员"),
      hidden: false,
      dead: !!(p.dead || (pi && pi.status && pi.status.dead))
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
  var sc = state.scenario || {};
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
  var sc = state.scenario || {};
  var pProj = isKpSide() ? sc : publicProject();
  var title = (pin.icon || (pin.kind === "pc" ? "🕵️" : pin.kind === "npc" ? "👤" : pin.kind === "loc" ? "📍" : pin.kind === "clue" ? "🔎" : "📌")) +
    " " + (meta.text || pin.label || "标记");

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
  if (pin.status) badges += '<span class="tag">' + esc(pin.status) + '</span>';
  if (isKpSide() && meta.hidden) badges += '<span class="tag">🔒 仅KP</span>';
  if (isPinned) badges += '<span class="tag" style="border-color:#f2cf74;color:#ffe699">📌 常驻</span>';

  var footHtml = isPinned
    ? '<div class="map-pin-card-foot"><div style="display:flex;gap:5px;flex-wrap:wrap">' + extraBtns + '</div><button class="sm ghost" style="padding:2px 7px;min-height:24px" onclick="app.mapFocusPin(null)">关闭 ✕</button></div>'
    : '<div class="map-pin-card-foot"><span class="map-pin-card-hint">点击常驻此文字框' + (pin.kind === "loc" ? ' · 双击进入内部图' : '') + '</span></div>';

  card.className = "map-pin-card" + (isPinned ? " pinned" : "");
  card.innerHTML =
    '<div class="map-pin-card-head"><b>' + esc(title) + '</b>' + badges + '</div>' +
    (bodyText ? '<div class="map-pin-card-body">' + esc(bodyText) + '</div>' : '') +
    refsHtml +
    ownRefsHtml +
    kpNoteHtml +
    footHtml;
  card.style.display = "block";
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
    getImgData: function (id) {
      var d = imgGet(id);
      if (!d && NET.online) requestImgs([id]);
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
    onPing: function (nx, ny) {
      if (!isKpSide() || !MAP_UI.locId) return;
      var loc = mapFindLoc(MAP_UI.locId);
      if (NET.online) {
        netPost("/event", {
          room: NET.room, from: NET.id, type: "mpping",
          payload: { locId: MAP_UI.locId, locName: loc ? (loc.name || "") : "", x: nx, y: ny, ts: Date.now() }
        }).catch(function () {});
      }
      if (window.COC_AUDIO) window.COC_AUDIO.playBuiltin("bell");
      flashChip("🎯 已向全房发送聚光灯定位");
    }
  });
  var chipsBox = $("mapPropChips");
  if (chipsBox && window.COC_MAP) {
    chipsBox.innerHTML = window.COC_MAP.PROP_PRESETS.map(function (pr) {
      return '<span class="chip" onclick="app.mapAddProp(\'' + pr.key + '\')" title="放置「' + esc(pr.label) + '」圆形小图标标记到地图中心">' + pr.icon + " " + esc(pr.label) + "</span>";
    }).join("") + '<span class="chip" onclick="app.mapAddProp(\'custom\')">📌 自定义</span>';
  }
}

function handleMapPingEvent(p) {
  if (!p || !p.locId) return;
  if (window.COC_AUDIO) window.COC_AUDIO.playBuiltin("bell");
  var loc = mapFindLoc(p.locId);
  var nm = (loc && loc.name) || p.locName || "地图";
  if (curTab() === "map" && MAP_UI.locId === p.locId && MAP_UI.board) {
    MAP_UI.board.ping(p.x, p.y, "🎯 守密人指点");
    return;
  }
  flashChip("🎯 守密人在地图「" + nm + "」上指了指某个位置");
  if (loc && loc.map && loc.map.imgId && curTab() === "map") {
    MAP_UI.locId = loc.id;
    renderMapView(true);
    if (MAP_UI.board) MAP_UI.board.ping(p.x, p.y, "🎯 守密人指点");
  }
}

function handleMapPushEvent(p) {
  if (!isKpSide() || !p || !p.data) return;
  if (imgUsedBytes() + p.data.length > IMG_BUDGET) {
    flashChip("图片存储已满，无法接收来自 COC-MAP 的底图", true);
    return;
  }
  var sc = state.scenario || {};
  sc.locations = sc.locations || [];
  var createNew = p.locId === "__new__";
  var loc = createNew ? null : ((p.locId ? findIn(sc.locations, p.locId) : null) || mapFindLoc(MAP_UI.locId) || sc.locations[0]);
  if (!loc) {
    loc = { id: uid(), parent: null, refs: [], name: (p.name || "场景地图").replace(/\.[a-z0-9]+$/i, ""), desc: "", secret: "", revealed: false, lines: [] };
    sc.locations.push(loc);
  }
  var iid = uid();
  if (!imgPut(iid, p.data)) return;
  var prev = loc.map || { fog: { enabled: false, ops: [] }, pins: [], overlays: [] };
  if (prev.imgId) imgDrop(prev.imgId);
  var prevOvById = {};
  (prev.overlays || []).forEach(function (o) {
    if (o && o.id) prevOvById[o.id] = !!o.revealed;
    if (o && o.imgId) imgDrop(o.imgId);
  });
  var nextOverlays = [];
  var revealedOverlayImgIds = [];
  if (Array.isArray(p.secretAreas) && p.secretAreas.length) {
    p.secretAreas.forEach(function (sa) {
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
      if (wasRevealed) revealedOverlayImgIds.push(oid);
    });
  }
  var nextPins = Array.isArray(prev.pins) ? prev.pins.slice() : [];
  var syncedCount = 0;
  if (Array.isArray(p.pins) && p.pins.length && window.COC_MAP) {
    if (p.replacePins) {
      nextPins = nextPins.filter(function (x) { return !x || String(x.id || "").indexOf("cm_") !== 0; });
    }
    p.pins.forEach(function (rawPin) {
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
  loc.map = {
    imgId: iid,
    w: +p.w || 1600,
    h: +p.h || 1000,
    name: p.name || "COC-MAP 底图",
    fog: prev.fog || { enabled: false, ops: [] },
    pins: nextPins,
    overlays: nextOverlays
  };
  MAP_UI.locId = loc.id;
  save(); renderAll(); publishNow();
  if (NET.online) serveImgs([iid].concat(revealedOverlayImgIds));
  var bits = [];
  if (nextOverlays.length) bits.push(nextOverlays.length + " 个隐藏区域开关");
  if (syncedCount) bits.push(syncedCount + " 个标记");
  flashChip("🗺 已接收 COC-MAP 推送底图到「" + (loc.name || "地点") + "」" + (bits.length ? "（含 " + bits.join("、") + "）" : ""));
}

function onProjectedMapChanged(locId) {
  if (!locId || isKpSide()) return;
  var loc = mapFindLoc(locId);
  if (!loc || !loc.map || !loc.map.imgId) return;
  MAP_UI.locId = locId;
  if (bcPending()) { flashChip("🗺 KP 投放了地图「" + (loc.name || "地图") + "」（检定结束后可前往查看）"); return; }
  var ae = document.activeElement;
  if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || "")) {
    flashChip("🗺 KP 投放了地图「" + (loc.name || "地图") + "」（可切到「🗺 地图」页查看）");
    renderMapView(true);
    return;
  }
  switchTab("map");
  flashChip("🗺 守密人投放了地图「" + (loc.name || "地图") + "」");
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
  var sc = state.scenario || {};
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
  ["select", "ping", "fog_reveal_rect", "fog_reveal_brush", "fog_hide_rect"].forEach(function (t) {
    var b = $("mt_" + t);
    if (b) b.classList.toggle("on", MAP_UI.tool === t);
  });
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
          return '<span class="map-pin-pill" onclick="app.mapFocusPin(\'' + p.id + '\')">' + esc((p.icon || "") + " " + (m.text || p.label || "标记")) + (p.status ? (' · ' + esc(p.status)) : '') + '</span>';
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
    box.innerHTML = '<div class="row" style="align-items:center"><b>' + esc((sel.icon || "") + " " + (meta.text || sel.label || "标记")) + '</b>' +
      (sel.status ? '<span class="tag">' + esc(sel.status) + '</span>' : '') +
      '<div class="spacer"></div><button class="sm ghost" onclick="app.mapFocusPin(null)">关闭详情</button></div>' + detailHtml + pinCustomRefsHtml + plOwnRefsHtml;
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
            return '<span class="map-pin-pill' + (m.hidden ? ' hidden' : '') + '" onclick="app.mapFocusPin(\'' + p.id + '\')">' +
              (m.hidden ? '🔒 ' : '') + esc((p.icon || "") + " " + (m.text || p.label || "标记")) + (p.status ? (' · ' + esc(p.status)) : '') + '</span>';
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
      var ri = refInfo(r, state.scenario || {});
      var isPriv = r.pub === false;
      var waitTarget = !isPriv && !kpRefTargetStatus(r.t, r.id).isPub;
      var lbl = (ri ? (ri.kind + "：" + ri.label) : (r.t + ":" + r.id));
      var tip = lbl + (isPriv ? "（仅KP可见）" : waitTarget ? "（引用已公开，目标条目尚未公开）" : "（已公开给PL）");
      return '<span class="refpair"><button type="button" class="map-pin-ref-chip' + (isPriv ? ' priv' : '') + '" onclick="app.jmp(\'scn\',\'' + r.t + '\',\'' + r.id + '\')" title="' + esc(tip) + '">' + (isPriv ? "🔒 " : "") + esc(lbl + (waitTarget ? " ·待目标公开" : "")) + ' ▸</button>' +
        '<button type="button" class="sm ghost" style="padding:1px 6px;min-height:22px" title="' + (isPriv ? '一键公开此引用给PL' : '隐藏此引用（仅KP可见）') + '" onclick="app.mapPinToggleRef(\'' + sel.id + '\',' + idx + ')">' + (isPriv ? "👁" : "🔒") + '</button>' +
        '<button type="button" class="sm ghost" style="padding:1px 6px;min-height:22px" title="移除引用" onclick="app.mapPinDelRef(\'' + sel.id + '\',' + idx + ')">×</button></span>';
    }).join("") +
    '<select style="width:auto;min-width:170px;min-height:28px;padding:2px 8px;font-size:12px" onchange="app.mapPinAddRef(\'' + sel.id + '\', this.value); this.value=\'\'">' +
      pickOptHtml(pubPick(state.scenario || {}, curLoc ? curLoc.id : null), '<option value="">+ 挂接线索 / 地点 / NPC 引用…</option>') +
    '</select>' +
  '</div>';

  box.innerHTML =
    '<div class="row" style="align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px">' +
      '<b>编辑标记：' + esc(km.text || sel.label || "标记") + '</b>' +
      (km.hidden ? '<span class="tag">🔒 当前对玩家不可见</span>' : '<span class="tag">👁 玩家可见</span>') +
      '<div class="spacer"></div>' +
      (canFlip ? '<button class="sm" onclick="app.mapPinToggleProp(\'' + sel.id + '\')">🔄 切换开关状态</button>' : '') +
      '<button class="sm ghost" onclick="app.mapPinToggleHide(\'' + sel.id + '\')">' + (sel.hidden ? '👁 取消手动隐藏' : '🔒 仅KP可见') + '</button>' +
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

function renderMapView(resetFit) {
  var view = $("view-map"); if (!view) return;
  var curLoc = mapEnsureSelection();
  var locs = mapVisibleLocations();
  var sel = $("mapLocSel");
  if (sel) {
    sel.innerHTML = locs.length
      ? locs.map(function (l) {
          var has = !!(l.map && l.map.imgId);
          var projTag = (state.scenario && state.scenario.activeMapLocId === l.id) ? " 📺" : "";
          var secTag = (isKpSide() && !l.revealed) ? " 🔒" : "";
          return '<option value="' + l.id + '">' + (has ? "🗺 " : "　 ") + esc(l.name || "（无名地点）") + projTag + secTag + "</option>";
        }).join("")
      : '<option value="">— 暂无地点地图 —</option>';
    if (curLoc) sel.value = curLoc.id;
  }

  renderMapCrumb(curLoc);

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
  var rmBtn = $("mapRemoveBtn"); if (rmBtn) rmBtn.style.display = (isKpSide() && hasMap) ? "" : "none";
  var useBtn = $("mapUseLocImgBtn");
  if (useBtn) useBtn.style.display = (isKpSide() && curLoc && (curLoc.imgs || []).length > 0) ? "" : "none";
  var fogWrap = $("mapFogWrap"); if (fogWrap) fogWrap.style.display = (isKpSide() && hasMap) ? "inline-flex" : "none";
  var projBtn = $("mapProjectBtn");
  if (projBtn) {
    var isProj = !!(curLoc && state.scenario && state.scenario.activeMapLocId === curLoc.id);
    projBtn.style.display = (isKpSide() && hasMap) ? "" : "none";
    projBtn.textContent = isProj ? "📺 正在投放中（点击取消）" : "📺 投放给全员";
    projBtn.classList.toggle("ghost", isProj);
  }

  var banner = $("mapProjBanner");
  if (banner) {
    var activeId = state.scenario && state.scenario.activeMapLocId;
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
      ? "滚轮缩放 · 拖空白平移 · 拖标记挪位 · 悬浮看内容 · 点击常驻文字框 · 双击子地点进内部图 · 右键指点"
      : "滚轮缩放 · 拖动平移 · 悬浮图标看内容 · 点击常驻文字框 · 双击地点/地图进入已下发的内部地图";
  }

  renderMapQuickAdds(curLoc);
  renderMapToolButtons(curLoc);
  renderMapInspector();

  if (MAP_UI.board) {
    MAP_UI.board.setIsKp(isKpSide());
    MAP_UI.board.setMap(hasMap ? curLoc.map : null, !!resetFit);
  }
  renderMapPinPopover();
}

app.openLocMap = function (locId) {
  if (locId) MAP_UI.locId = locId;
  MAP_UI.selectedPinId = null;
  switchTab("map");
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
  var sc = state.scenario; sc.locations = sc.locations || [];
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
  var base = (typeof NET !== "undefined" && NET.base) ? NET.base : (location.origin && location.origin.indexOf("http") === 0 ? location.origin : "http://127.0.0.1:7788");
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
    var prev = loc.map || { fog: { enabled: false, ops: [] }, pins: [] };
    if (prev.imgId) imgDrop(prev.imgId);
    loc.map = { imgId: iid, w: r.w, h: r.h, name: r.name, fog: prev.fog || { enabled: false, ops: [] }, pins: prev.pins || [] };
    save(); renderAll(); publishNow();
    if (NET.online) serveImgs([iid]);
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
  var prev = loc.map || { fog: { enabled: false, ops: [] }, pins: [] };
  if (prev.imgId) imgDrop(prev.imgId);
  loc.map = { imgId: iid, w: m.w || 1600, h: m.h || 1000, name: m.name || "地点底图", fog: prev.fog || { enabled: false, ops: [] }, pins: prev.pins || [] };
  save(); renderAll(); publishNow();
  if (NET.online) serveImgs([iid]);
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
    if (state.scenario.activeMapLocId === loc.id) state.scenario.activeMapLocId = null;
    MAP_UI.selectedPinId = null;
    save(); renderAll(); publishNow();
    flashChip("已移除此地点的互动地图");
  });
};
app.mapProjectCurrent = function () {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId);
  if (!loc || !loc.map || !loc.map.imgId) { flashChip("请先为当前地点导入底图", true); return; }
  if (state.scenario.activeMapLocId === loc.id) {
    state.scenario.activeMapLocId = null;
    save(); renderMapView(); publishNow();
    flashChip("已取消全房地图投放");
    return;
  }
  var doProject = function () {
    state.scenario.activeMapLocId = loc.id;
    logShow("🗺 守密人投放了地图：「" + esc(loc.name || "无名地点") + "」");
    save(); renderAll(); publishNow();
    if (NET.online) {
      var sids = [loc.map.imgId];
      (loc.map.overlays || []).forEach(function (o) { if (o && o.revealed && o.imgId) sids.push(o.imgId); });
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
  if (!isKpSide()) return;
  MAP_UI.tool = tool || "select";
  if (MAP_UI.board) MAP_UI.board.setTool(MAP_UI.tool);
  renderMapToolButtons(mapFindLoc(MAP_UI.locId));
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
  var n = (pins || []).length;
  var angle = n * 1.15;
  var dist = Math.min(0.22, 0.04 * Math.sqrt(n));
  return { x: Math.max(0.08, Math.min(0.92, 0.5 + Math.cos(angle) * dist)), y: Math.max(0.08, Math.min(0.92, 0.5 + Math.sin(angle) * dist)) };
}
app.mapQuickAdd = function (kind, refId) {
  if (!isKpSide() || !refId) return;
  var loc = mapFindLoc(MAP_UI.locId);
  if (!loc || !loc.map) return;
  loc.map.pins = loc.map.pins || [];
  var pos = mapDropPos(loc.map.pins);
  var pin = { id: "p_" + uid(), kind: kind, refId: refId, x: pos.x, y: pos.y, label: "", icon: "", color: "", status: "", hidden: false, kpNote: "" };
  loc.map.pins.push(pin);
  MAP_UI.selectedPinId = pin.id;
  if (MAP_UI.board) MAP_UI.board.selectPin(pin.id);
  save(); renderMapView(); publishNow();
  flashChip("已放到地图中央，直接拖动调整位置");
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
    hidden: false, kpNote: ""
  };
  loc.map.pins.push(pin);
  MAP_UI.selectedPinId = pin.id;
  if (MAP_UI.board) MAP_UI.board.selectPin(pin.id);
  save(); renderMapView(); publishNow();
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
  if (ov.revealed && NET.online && ov.imgId) serveImgs([ov.imgId]);
  flashChip(ov.revealed ? ("✨ 已向玩家显现隐藏区域「" + (ov.name || "密室") + "」") : ("🔒 已重新隐藏区域「" + (ov.name || "密室") + "」"));
};
app.mapPinToggleHide = function (pinId) {
  if (!isKpSide()) return;
  var loc = mapFindLoc(MAP_UI.locId); if (!loc || !loc.map) return;
  var pin = (loc.map.pins || []).filter(function (p) { return p.id === pinId; })[0]; if (!pin) return;
  pin.hidden = !pin.hidden;
  save(); renderMapView(); publishNow();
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

/* ============================================================
   KP 改绑卡主 · 换设备迁移码 · 浏览器防丢云备份
   ============================================================ */
var STORAGE_OK = true;
var LS_CLOUD_CRED = ls("cloud_cred_v1");
var CLOUD = { account: "", pin: "", enabled: false, timer: null, syncing: false, lastSyncAt: 0, lastErr: "" };
var LAST_MIGRATE_CODE = "";

function ownerDisplayName(ownerId) {
  if (!ownerId) return "未绑定";
  var r = NET.roster && NET.roster[ownerId];
  if (r && r.name) return r.name;
  return ownerId.length > 8 ? ownerId.slice(0, 8) : ownerId;
}

app.rebindOwner = function (invId) {
  if (MODE !== "kp") return;
  var inv = findInv(invId); if (!inv) return;
  var modal = $("rebindModal"), body = $("rebindBody");
  if (!modal || !body) return;
  var now = Date.now();
  var pls = Object.keys(NET.roster || {}).filter(function (cid) {
    var r = NET.roster[cid];
    return r && r.role !== "kp" && r.role !== "ob";
  }).map(function (cid) {
    var r = NET.roster[cid];
    var held = state.investigators.filter(function (x) { return x.owner === cid; }).map(function (x) { return invPlain(x); });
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
  if (MODE !== "kp") return;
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
    swapTargets(state.scenario && state.scenario.clues);
    swapTargets(state.scenario && state.scenario.locations);
  }
  save(); renderAll();
  if (NET.online && NET.role === "kp") {
    NET.lastKpSig = kpSig();
    publishSnapshot();
    netPost("/event", {
      room: NET.room, from: NET.id, type: "rebind",
      payload: { invId: inv.id, oldOwner: oldOwner, newOwner: newOwnerId, inv: inv }
    }).catch(function () {});
  }
  logShow("🔄 守密人已将调查员「" + esc(invPlain(inv)) + "」改绑给「" + esc(ownerDisplayName(newOwnerId)) + "」" + (migrateTargets ? "（含定向线索权限）" : ""));
  app.closeRebindModal();
  flashChip("🔄 已将「" + invPlain(inv) + "」改绑给 " + ownerDisplayName(newOwnerId));
};

function plWasRebound(p) {
  if (!p || !p.invId || !canAct()) return;
  var myId = NET.id || netId();
  if (p.newOwner === myId && p.inv) {
    var clone = JSON.parse(JSON.stringify(p.inv));
    clone.owner = myId;
    clone.onstage = 1;
    state.investigators.forEach(function (x) { if (x.id !== clone.id && x.onstage) x.onstage = 0; });
    var idx = -1;
    for (var i = 0; i < state.investigators.length; i++) {
      if (state.investigators[i].id === clone.id) { idx = i; break; }
    }
    if (idx >= 0) state.investigators[idx] = clone; else state.investigators.push(clone);
    state.myInvId = clone.id;
    state.active = clone.id;
    ensureCur(clone);
    save(); renderAll(); renderNetPublic();
    NET.lastPlSig = plSig();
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
    if (state.myInvId === p.invId) state.myInvId = "";
    save(); renderAll(); renderNetPublic();
    NET.lastPlSig = plSig();
    if (cur) logShow("🔄 调查员「" + esc(invPlain(cur)) + "」已被守密人改绑给其他设备，本机切换为只读副本。");
    flashChip("🔄 你的调查员已被改绑给其他设备", true);
  }
}

/* ---- Player Personal Profile Bundle (Migration + Cloud Vault) ---- */
function plApiBase() {
  var b = (NET.base || "").trim();
  if (!b && $("netBasePl")) b = ($("netBasePl").value || "").trim();
  if (!b && !window.cocDesktop && /^https?:$/i.test(location.protocol)) b = location.origin;
  return b.replace(/\/+$/, "");
}

function buildPlProfileBundle() {
  var curSlug = CUR ? CUR.slug : "";
  var statesMap = {};
  (CAMPAIGNS || []).forEach(function (c) {
    if (!c || !c.slug) return;
    var st = null;
    if (CUR && c.slug === CUR.slug) st = state;
    else { try { st = JSON.parse(localStorage.getItem(campKey(c.slug)) || "null"); } catch (e) {} }
    if (!st || typeof st !== "object") return;
    /* Keep player's own cards & essentials compact so bundle fits comfortably across devices */
    var copy = JSON.parse(JSON.stringify(st));
    if (Array.isArray(copy.log) && copy.log.length > 200) copy.log = copy.log.slice(0, 200);
    statesMap[c.slug] = copy;
  });
  var noteImgs = {};
  var noteImgBytes = 0;
  if (NOTE && Array.isArray(NOTE.imgs)) {
    NOTE.imgs.forEach(function (m) {
      if (!m || !m.id) return;
      var d = noteImgGet(m.id);
      if (d && noteImgBytes + d.length <= 4500000) {
        noteImgs[m.id] = d;
        noteImgBytes += d.length;
      }
    });
  }
  return {
    __type: "coc-pl-profile",
    v: 1,
    savedAt: Date.now(),
    netId: NET.id || netId(),
    chatName: (function () { try { return localStorage.getItem(LS_CHATNAME) || ""; } catch (e) { return ""; } })(),
    netName: ($("netNamePl") && $("netNamePl").value.trim()) || NET.name || "",
    room: NET.room || ($("netRoomPl") && $("netRoomPl").value.trim()) || (CUR && CUR.net && CUR.net.room) || (CUR && CUR.name) || "",
    curSlug: curSlug,
    campaigns: JSON.parse(JSON.stringify(CAMPAIGNS || [])),
    states: statesMap,
    enc: encLoad(),
    note: { text: (NOTE && NOTE.text) || "", imgs: (NOTE && Array.isArray(NOTE.imgs)) ? NOTE.imgs.slice() : [], at: (NOTE && NOTE.at) || Date.now() },
    noteImgs: noteImgs
  };
}

function applyPlProfileBundle(bundle, opts) {
  opts = opts || {};
  if (!bundle || typeof bundle !== "object" || bundle.__type !== "coc-pl-profile") return false;
  var prevNetId = NET.id || netId();
  if (bundle.netId && typeof bundle.netId === "string") {
    NET.id = bundle.netId;
    try { localStorage.setItem(ls("netid_v1"), bundle.netId); } catch (e) {}
  }
  if (typeof bundle.chatName === "string" && bundle.chatName) {
    try { localStorage.setItem(LS_CHATNAME, bundle.chatName); } catch (e) {}
    if ($("chatName")) $("chatName").value = bundle.chatName;
  }
  if (typeof bundle.netName === "string" && bundle.netName) {
    NET.name = bundle.netName;
    if ($("netNamePl")) $("netNamePl").value = bundle.netName;
  }
  if (bundle.room && $("netRoomPl") && !$("netRoomPl").value.trim()) {
    $("netRoomPl").value = bundle.room;
  }
  if (bundle.enc && typeof bundle.enc === "object") {
    try { localStorage.setItem(ENC_KEY, JSON.stringify(bundle.enc)); } catch (e) {}
  }
  if (bundle.note && typeof bundle.note === "object" && noteOk()) {
    NOTE.text = String(bundle.note.text || "");
    NOTE.imgs = Array.isArray(bundle.note.imgs) ? bundle.note.imgs.filter(function (m) { return m && m.id; }) : [];
    NOTE.at = +bundle.note.at || Date.now();
    try { localStorage.setItem(NOTE_KEY, JSON.stringify({ text: NOTE.text, imgs: NOTE.imgs, at: NOTE.at })); } catch (e) {}
    if (bundle.noteImgs && typeof bundle.noteImgs === "object") {
      Object.keys(bundle.noteImgs).forEach(function (id) {
        if (bundle.noteImgs[id]) noteImgPut(id, bundle.noteImgs[id]);
      });
    }
    var ta = $("noteText"); if (ta) ta.value = NOTE.text;
    noteRenderImgs(); notePaint();
  }
  if (Array.isArray(bundle.campaigns) && bundle.campaigns.length) {
    bundle.campaigns.forEach(function (c) {
      if (!c || !c.slug) return;
      var ex = findCampBySlug(c.slug);
      if (!ex) CAMPAIGNS.push(ensureNet(JSON.parse(JSON.stringify(c))));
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
    var targetSlug = (bundle.curSlug && findCampBySlug(bundle.curSlug)) ? bundle.curSlug : (CAMPAIGNS[0] && CAMPAIGNS[0].slug);
    if (targetSlug) {
      setCur(targetSlug);
      var loaded = (bundle.states && bundle.states[targetSlug]) ? JSON.parse(JSON.stringify(bundle.states[targetSlug])) : ensureCampaignState(targetSlug);
      state = loaded;
      state.investigators = state.investigators || [];
      state.investigators.forEach(ensureCur);
      adoptMyInv();
    }
  }
  if (!opts.silent) {
    renderAll();
    if (NET.online && NET.id !== prevNetId) {
      /* Re-join room under restored netId so KP roster & card ownership align immediately */
      var oldRoom = NET.room;
      netPost("/leave", { room: oldRoom, id: prevNetId, token: NET.token }).catch(function () {});
      app.netConnectPl();
    }
    flashChip("✅ 已恢复玩家身份、角色卡、遇见记录与笔记");
    logShow("📱 已成功恢复个人存档（继承身份 ID：" + esc(NET.id) + "）");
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
  if (MODE !== "pl") return;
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
  if (MODE !== "pl") return;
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
  if (MODE !== "pl") return;
  var bundle = buildPlProfileBundle();
  var name = (bundle.netName || "玩家存档").replace(/[\\/:*?"<>|]+/g, "_");
  download("COC玩家迁移包-" + name + "-" + stamp() + ".json", JSON.stringify(bundle));
  flashChip("💾 已导出个人迁移包（含身份 ID、角色卡、遇见记录与笔记）");
};

app.importPlProfile = function (ev) {
  var f = ev && ev.target && ev.target.files && ev.target.files[0];
  if (ev && ev.target) ev.target.value = "";
  if (!f || MODE !== "pl") return;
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
  var payload = CLOUD.enabled ? JSON.stringify({ account: CLOUD.account, pin: CLOUD.pin, lastSyncAt: CLOUD.lastSyncAt }) : "";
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
  if (MODE !== "pl") return;
  var raw = "";
  try { raw = localStorage.getItem(LS_CLOUD_CRED) || ""; } catch (e) {}
  if (!raw) { try { raw = sessionStorage.getItem(LS_CLOUD_CRED) || ""; } catch (e) {} }
  if (raw) {
    try {
      var o = JSON.parse(raw);
      if (o && o.account && o.pin) {
        CLOUD.account = String(o.account);
        CLOUD.pin = String(o.pin);
        CLOUD.enabled = true;
        CLOUD.lastSyncAt = +o.lastSyncAt || 0;
      }
    } catch (e) {}
  }
  renderCloudUi();
}

function renderCloudUi() {
  var accIn = $("cloudAccIn"), pinIn = $("cloudPinIn"), st = $("cloudStatus"), unbind = $("cloudUnbindBtn"), foldTag = $("plSyncFoldTag");
  if (accIn && CLOUD.account && !accIn.value) accIn.value = CLOUD.account;
  if (pinIn && CLOUD.pin && !pinIn.value) pinIn.value = CLOUD.pin;
  if (unbind) unbind.style.display = CLOUD.enabled ? "" : "none";
  if (foldTag) {
    foldTag.textContent = CLOUD.enabled
      ? ("☁ 自动备份已开启（" + CLOUD.account + "）")
      : (!STORAGE_OK ? "⚠ 存储受限 · 强烈建议开启云备份" : "点开迁移 / 开启云备份");
  }
  if (!st) return;
  if (!CLOUD.enabled) {
    st.textContent = "未开启云端自动备份（推荐手机/平板及浏览器玩家开启，彻底防止 IP 变化或 Safari 清缓存丢档）";
    st.style.color = "";
    return;
  }
  if (CLOUD.syncing) {
    st.textContent = "☁ 正在同步到 KP 服务器（存档名：" + CLOUD.account + "）…";
    st.style.color = "var(--gold2)";
    return;
  }
  if (CLOUD.lastErr) {
    st.textContent = "⚠ 云备份暂未同步（" + CLOUD.lastErr + "），联机恢复后会自动重试";
    st.style.color = "#e9a99f";
    return;
  }
  st.textContent = "☁ 已开启自动备份（存档名：" + CLOUD.account + "）· " + (CLOUD.lastSyncAt ? ("上次备份：" + modWhen(CLOUD.lastSyncAt)) : "等待首次同步");
  st.style.color = "var(--ok)";
}

function initBrowserStorageGuard() {
  if (window.cocDesktop || MODE !== "pl") return;
  if (navigator.storage && typeof navigator.storage.persist === "function") {
    navigator.storage.persist().catch(function () {});
  }
  var warn = $("browserStorageWarn");
  if (!warn) return;
  if (!STORAGE_OK) {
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
  if (MODE !== "pl" || !CLOUD.enabled || !CLOUD.account || !CLOUD.pin) return Promise.resolve(false);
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
  if (MODE !== "pl" || !CLOUD.enabled || !CLOUD.account || !CLOUD.pin) return;
  if (CLOUD.timer) clearTimeout(CLOUD.timer);
  CLOUD.timer = setTimeout(function () {
    CLOUD.timer = null;
    pushCloudBackup(true);
  }, 2200);
}

app.cloudBindAndSave = function () {
  if (MODE !== "pl") return;
  var acc = ($("cloudAccIn") && $("cloudAccIn").value || "").trim();
  var pin = ($("cloudPinIn") && $("cloudPinIn").value || "").trim();
  if (!acc) { ui.tell("请先填写云存档名（例如你的昵称或角色名）。"); return; }
  if (pin.length < 4) { ui.tell("请设置至少 4 位个人口令。"); return; }
  if (!plApiBase()) { ui.tell("请先填写 KP 服务器地址。"); return; }
  CLOUD.account = acc; CLOUD.pin = pin; CLOUD.enabled = true;
  cloudSaveCred();
  pushCloudBackup(false);
};

app.cloudLoad = function () {
  if (MODE !== "pl") return;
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
  if (MODE !== "pl") return;
  CLOUD.enabled = false;
  if (CLOUD.timer) { clearTimeout(CLOUD.timer); CLOUD.timer = null; }
  cloudSaveCred();
  renderCloudUi();
  flashChip("已暂停本机自动云备份（KP 服务器上的旧备份仍保留）");
};

/* ============================================================
   UI Simplification Helpers (Guide, ? Help, Mini Tabs, Talk Extras, Dropdowns)
   ============================================================ */
var HELP_TEXTS = {
  kpbar: {
    title: "检定广播与团内时钟",
    msg: "• 检定广播：勾选多名调查员和多项检定一次性摊出，玩家弹窗点击即按各自卡面掷完，全员交齐自动汇总。\n• 团内时钟：开启后可按分钟/小时推进游戏内虚拟时间，新日志自动带时刻戳；跨天时自动清零调查员单日掉 SAN 累计。"
  },
  dice: {
    title: "技能检定与暗骰说明",
    msg: "• 支持 1~2 枚奖励骰 / 惩罚骰、修正加值、孤注一掷（Push）与 🔥 燃运。\n• KP 端仅鉴定 NPC：选到「·未公开」NPC 不会公开他，下发给玩家的日志与骰池会自动脱敏为「未知NPC」。\n• 判级规则（简化房规 vs CoC 7e 标准）与备注收在卡片下方「⚙ 更多选项」里。"
  },
  talk: {
    title: "跑团对话 · 骰娘快捷指令",
    msg: "行首输入「.」或「。」即可快捷掷骰（指令本身不污染对话记录）：\n\n.r 3d6+2       纯掷骰\n.rh 1d100      暗骰（仅自己与 KP 可见）\n.ra 侦查        常规技能检定（或 .ra 70 开门）\n.rb / .rb2     1~2 枚奖励骰检定\n.rp / .rp2     1~2 枚惩罚骰检定\n.sc 1/1d6      理智检定（成功扣/失败扣）\n.ti / .li      即时 / 总结疯狂症状表\n.en 技能名      幕间成长检定\n.st            查看角色属性快照\n.coc           随机生成 7e 调查员属性"
  },
  combat: {
    title: "战斗 · 先攻与快捷伤害",
    msg: "• 先攻按 DEX 从高到低自动排序（同敏比 SIZ）；谁行动完点「已行动」，全员动完点「下一轮」。\n• KP 可在「参战名单」勾选已公开 NPC 或按人数展开路人。\n• 「战斗伤害 · 快捷」会读取当前调查员的自定义武器栏，正确区分近战 DB / 远程无 DB，伤害自动扣在所选目标身上。"
  },
  chars: {
    title: "调查员卡与本团上阵",
    msg: "• 一个团本里每位 PL 只跑一张调查员卡：建卡/导入后点卡上「📤 提交本团上阵」才会交给 KP。\n• KP 点击「开团」后，PL 数值锁定由 KP 统一落账（PL 仍可改随身物品、武器栏，以及 SanCheck/燃运变动）。\n• 玩家临时换设备时，KP 可直接在卡上点「🔄 改绑卡主」将卡与定向线索权限无缝移交新设备。"
  },
  san: {
    title: "理智（SAN）与疯狂规则",
    msg: "• 掷 d100 ≤ 当前 SAN 为成功（扣成功值），否则扣失败值。\n• 单次损失 ≥ 5 点时，可点「🌀 疯狂症状助手」做智力（INT）检定并掷即时/总结症状与恐惧/躁狂症。\n• 单日累计掉 SAN ≥ 当日初始 SAN 的 1/5 会自动提醒不定性疯狂。"
  },
  npc: {
    title: "NPC 露面与隐藏身份",
    msg: "• 点 ▸ 展开可在卡内预填检定（数值仅 KP 可见）。\n• 同一个 NPC 可按地点独立控制露面，「仅」表示只在当前地点公开。\n• 隐藏身份（如「深潜者混血」）有独立公开开关；未公开前绝不泄露给玩家。"
  },
  storage: {
    title: "快照 · 自动备份 · 本机清理",
    msg: "• 存档快照：手动保存当前团本状态，随时回滚。\n• 自动备份：改动时最多滚动保留 8 份（间隔 ≥ 3 分钟，不含图片）。\n• 本机存档清单：查看各团本占用空间，支持逐团彻底清除（需输入口令确认，清除前请先导出团本）。"
  },
  net: {
    title: "局域网联机与同步灯说明",
    msg: "• KP 使用桌面内置同步服务器（默认 7788 端口），把页面上的 Radmin / 局域网地址发给队友即可。\n• 手机 / 平板 / 其他电脑免安装：直接浏览器打开 http://KP的IP:7788 即可进房。\n• 顶栏同步灯：● 已同步（正常）、◐ 同步变慢/后台降频（自动重试）、⚠ 连不上服务器（断线期间可离线看缓存）。\n• 玩家换设备或防 Safari 清缓存：在下方展开「📱 换设备迁移码 · 云存档自动备份」。"
  },
  explore: {
    title: "地点 · 见闻与隐私边界",
    msg: "• 这里只显示守密人已公开（或定向发给你）的地点、线索与露面 NPC。\n• 只要某 NPC 公开露过一次面，就会记入「我遇见过的 NPC」；你写下的记录与虚线绿底「✎ 我的标注」仅存本机，KP 看不到。\n• 未公开 NPC 的幕后检定只显示「未知NPC」，公开后旧记录也保持脱敏。"
  }
};

app.showHelp = function (topic) {
  var h = HELP_TEXTS[topic];
  if (!h) return;
  ui.tell(h.msg, { title: h.title, icon: "💡" });
};

app.openGuide = function () {
  if (curTab() === "guide") switchTab("dice");
  else switchTab("guide");
};

app.switchMoreDice = function (which) {
  var isOpp = which === "opp";
  var c = $("moreDiceCustom"), o = $("moreDiceOpp");
  if (c) c.style.display = isOpp ? "none" : "";
  if (o) o.style.display = isOpp ? "" : "none";
  var tc = $("mdTabCustom"), to = $("mdTabOpp");
  if (tc) tc.classList.toggle("on", !isOpp);
  if (to) to.classList.toggle("on", isOpp);
};

app.toggleTalkExtras = function (force) {
  var box = $("talkExtras"); if (!box) return;
  var open = typeof force === "boolean" ? force : (box.style.display === "none" || !box.style.display);
  box.style.display = open ? "" : "none";
  app.syncTalkExtrasBadge();
};

app.syncTalkExtrasBadge = function () {
  var btn = $("talkExtrasBtn"); if (!btn) return;
  var spk = $("nlSpeaker") && $("nlSpeaker").value;
  var wh = $("nlWhisper") && $("nlWhisper").value;
  var parts = [];
  if (spk) parts.push("NPC发言");
  if (wh) parts.push("🔒密语中");
  btn.textContent = parts.length ? ("📎 " + parts.join(" · ")) : "📎 附加（索引/NPC/密语）";
  btn.classList.toggle("on", parts.length > 0);
  if (parts.length) btn.style.borderColor = "var(--gold2)";
  else btn.style.borderColor = "";
};

app.toggleDd = function (id, ev) {
  if (ev && ev.stopPropagation) ev.stopPropagation();
  var el = $(id); if (!el) return;
  var was = el.classList.contains("open");
  app.closeAllDd();
  if (!was) el.classList.add("open");
};

app.closeAllDd = function () {
  document.querySelectorAll(".dd-wrap.open").forEach(function (x) { x.classList.remove("open"); });
};

document.addEventListener("click", function () { app.closeAllDd(); });

/* 观察者这一端唯一的写动作是场外聊天：下面这些"要动手"的入口统一在门口拦掉。
   界面已经用 .ob-hide 收掉了它们的按钮，这里再包一层是给程序化调用（和自检用例）兜底。
   必须放在最后一刻包：app 上的函数是散着往后定义的，早一步包会漏掉后面那些（笔记抽屉就在后面）。 */
["cbStart", "cbNext", "cbEnd", "cbClear", "cbToggleDone", "cbOut", "cbMove", "cbAddInv", "cbAddNpc", "cbPick", "cbPickAll", "cbJoin", "cbDone",
 "newInvestigator", "addSampleInvestigator", "submitOnstage", "delInvestigator", "importCard", "importXlsx",
 "charField", "charAttrNum", "charAttr", "charSkill", "charAddSkill", "charDelSkill", "renameSkill", "renameInv", "setStatus",
 "addImgs", "delImg", "nlAddImg", "addIndexRef", "toggleIndexRefPub", "delIndexRef", "encNote",
 "exportAll", "importAll", "clearLocal", "exportCard",
 "noteToggle", "noteTyped", "noteBlur", "notePaste", "notePick", "noteUsePick", "noteClear", "noteDelImg",
 /* 上面是建卡与笔记那一摊；下面把「只有守密人才有的动作」也一并挡掉：编撰剧本、跑团对话编排、
    团本与房间管理、日志与备份、团内时钟、检定广播。界面上这些页和卡本就不出现（.kp-only、.ob-hide），
    这里再包一层只为一件事：OB 这端不管从哪条路进来，都不许动数据。
    翻局面的入口留在外面——切团本、看卡、跳转、聊天、悬浮窗拖动都算读，不算动手。 */
 "setMod", "toggleRunning", "checkSkillInline", "setCur", "setMeta", "dropFromRoster",
 "manualSan", "recoverSan", "recalcSan",
 "addLocation", "updLoc", "revealLoc", "delLocation", "toggleClueOpen", "toggleAllClues",
 "pfTogglePanel", "pfAdd", "pfDel", "pfToggleOpen", "pfField", "pfAddItem", "pfDelItem", "pfSetNpcLoc", "pfAddLink", "pfToggleLinkPub", "pfToggleLinkBidir", "pfDelLink", "pfRun",
 "addClue", "updClue", "toggleClue", "delClue",
 "addNpc", "updNpc", "updNpcCt", "setNpcMob", "delNpc", "toggleNpcOpen", "toggleAllNpcs", "toggleNpcHpub",
 "addNpcAppear", "toggleNpcAppear", "delNpcAppear", "setNpcVisibleAll", "showNpcOnlyAt",
 "addNpcCheck", "updNpcCheck", "delNpcCheck", "rollNpcCheck", "npcQuickCheck", "checkNpc",
 "addLine", "updLine", "delLine", "sendLine", "nlAddRef", "nlToggleRef", "nlDelRef", "nlClear",
 "exportLog", "clearLog", "saveSlot", "loadSlot", "delSlot",
 "bkNow", "bkToggle", "bkDel", "bkRestore", "wipeCampaign", "wipeAllCampaigns",
 "clockEnable", "clockDisable", "clockStep", "clockMorning", "clockSet",
 "newCampaign", "renameCampaign", "delCampaign", "saveCampaignPw",
 "netConnectKp", "netRoomKpChange", "netObToggle", "netAutoOffToggle", "netShutdownServer", "netPublishNow",
 "bcGo", "bcRecall", "bcAgain", "bcWipe", "bcRoll", "bcSelInv", "bcSelOpt", "bcAllInv", "bcNoInv", "bcNoOpt", "bcSearch", "bcNote",
 "setRuleMode", "toggleHouseRule", "setHouseRuleNote", "applyHouseRulePreset", "rollOpposed", "rollNewInvestigator", "toggleSkillGrowth", "runGrowthOne", "runGrowthAll", "runLuckRecovery", "clearAllGrowth",
 "addWeapon", "updWeapon", "delWeapon", "resetDailySan", "madRollInt", "madRollTable", "madApplyPhobia",
 "toggleTargetVis", "clearTargetVis", "exportReplayHtml", "exportReplayMd", "restartDesktopServer",
 "audioPlaySfx", "audioStop", "audioAddFiles", "audioPlayTrack",
 "mapCreateFirstLoc", "mapOpenStudio", "mapUploadBase", "mapUseExistingImg", "mapRemoveBase", "mapProjectCurrent",
 "mapToggleFog", "mapSetTool", "mapSetBrush", "mapFogUndo", "mapFogReset", "mapFogRevealAll",
 "mapQuickAdd", "mapAddProp", "mapPinField", "mapPinAddRef", "mapPinToggleRef", "mapPinDelRef", "mapPlPinAddRef", "mapPlPinDelRef", "mapPinToggleHide", "mapPinToggleProp", "mapPinDelete", "mapToggleOverlay",
 "rebindOwner", "applyRebindOwner", "migrateCreate", "migrateClaim", "exportPlProfile", "importPlProfile",
 "cloudBindAndSave", "cloudLoad", "cloudUnbind"
].forEach(function (k) {
  var raw = app[k];
  app[k] = function () { if (!canAct()) { obBlock(); return; } return raw.apply(app, arguments); };
});

document.addEventListener("DOMContentLoaded", init);
})();
