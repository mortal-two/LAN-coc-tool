/* ============================================================
   CoC Soundboard & BGM Sync Engine
   - Built-in Web Audio API synthesized atmosphere & SFX (zero files needed)
   - Supports KP uploading custom local audio tracks to LAN server (/audio)
     and broadcasting play/stop/loop commands to PL & OB in real time
   - Independent local volume & mute controls for each user
   ============================================================ */
(function (root) {
  "use strict";

  var ctx = null;
  var activeDrone = null;
  var bgmAudio = null;
  var sfxVol = 0.7;
  var bgmVol = 0.55;
  var muted = false;
  var currentBgm = { id: "", name: "", playing: false, loop: true };
  var tracks = []; // KP local catalog: [{ id, name, mime, size, uploaded }]
  var onChangeCb = null;

  var BUILTIN_SFX = [
    { id: "dice", label: "🎲 掷骰声", kind: "sfx" },
    { id: "san", label: "🧠 理智震颤", kind: "sfx" },
    { id: "heartbeat", label: "💓 心跳加速", kind: "sfx" },
    { id: "thunder", label: "⚡ 远方惊雷", kind: "sfx" },
    { id: "whisper", label: "👁 诡秘低语", kind: "sfx" },
    { id: "bell", label: "🔔 提示钟声", kind: "sfx" },
    { id: "drone_dark", label: "🌫 幽暗嗡鸣（循环）", kind: "ambient" },
    { id: "drone_rain", label: "🌧 深夜雨声（循环）", kind: "ambient" }
  ];

  var AUTO_SFX_RULES = [
    { key: "dice", sfx: "dice", label: "🎲 掷骰 / 检定 / 伤害", desc: "公开检定、对抗、伤害与玩家骰点（KP 暗骰不外放）" },
    { key: "san", sfx: "san", label: "🧠 掉 SAN(≥5) / 疯狂", desc: "单次掉 SAN≥5、理智归 0、疯狂症状或标记疯狂" },
    { key: "heartbeat", sfx: "heartbeat", label: "💓 开战 / 广播 / 重伤", desc: "战斗开始、检定/群体 SC 广播或调查员遭受重伤" },
    { key: "thunder", sfx: "thunder", label: "⚡ 大失败 / 调查员死亡", desc: "公开检定掷出大失败，或标记调查员死亡" },
    { key: "whisper", sfx: "whisper", label: "👁 密语 / 定向机密线索", desc: "发密语或定向私密线索（仅 KP 与该收件玩家可听见）" },
    { key: "bell", sfx: "bell", label: "🔔 公开线索·地点·NPC / 聚光灯", desc: "公开条目、触发公开公式或发送地图聚光灯指点" }
  ];

  function normalizeAutoSfx(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    var srcRules = src.rules && typeof src.rules === "object" ? src.rules : {};
    var rules = {};
    AUTO_SFX_RULES.forEach(function (r) {
      rules[r.key] = srcRules[r.key] === undefined ? true : !!srcRules[r.key];
    });
    return { enabled: !!src.enabled, rules: rules };
  }

  function resolveAutoSfxForLog(entry) {
    if (!entry || typeof entry !== "object") return null;
    if (entry.priv || entry.to === "__kp") return null;
    var text = String(entry.text || "");
    if (entry.kind === "san") {
      if (/疯狂|归\s*0/.test(text)) return "san";
      var m = text.match(/扣\s*(\d+)/);
      if (m && parseInt(m[1], 10) >= 5) return "san";
      return null;
    }
    if (entry.kind === "dice") {
      if (/大失败/.test(text)) return "thunder";
      return "dice";
    }
    return null;
  }

  function ensureCtx() {
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === "suspended") ctx.resume().catch(function () {});
    return ctx;
  }

  function makeNoiseBuffer(ac, seconds) {
    var len = Math.floor(ac.sampleRate * seconds);
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function stopAmbient() {
    if (activeDrone) {
      try { activeDrone.stop(); } catch (e) {}
      activeDrone = null;
    }
  }

  function playBuiltin(id) {
    if (muted) return;
    var ac = ensureCtx(); if (!ac) return;
    var now = ac.currentTime;
    var master = ac.createGain();
    master.gain.setValueAtTime(sfxVol, now);
    master.connect(ac.destination);

    if (id === "dice") {
      for (var i = 0; i < 4; i++) {
        var osc = ac.createOscillator(), g = ac.createGain();
        osc.type = "triangle";
        var t = now + i * 0.055;
        osc.frequency.setValueAtTime(220 + Math.random() * 260, t);
        osc.frequency.exponentialRampToValueAtTime(90, t + 0.045);
        g.gain.setValueAtTime(0.28, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        osc.connect(g); g.connect(master);
        osc.start(t); osc.stop(t + 0.055);
      }
      return;
    }

    if (id === "san") {
      [110, 116.5, 233].forEach(function (f) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = "sawtooth";
        var flt = ac.createBiquadFilter();
        flt.type = "lowpass"; flt.frequency.setValueAtTime(650, now);
        flt.frequency.exponentialRampToValueAtTime(160, now + 1.5);
        o.frequency.setValueAtTime(f, now);
        o.frequency.linearRampToValueAtTime(f * 0.88, now + 1.5);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.18, now + 0.12);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
        o.connect(flt); flt.connect(g); g.connect(master);
        o.start(now); o.stop(now + 1.65);
      });
      return;
    }

    if (id === "heartbeat") {
      [0, 0.22, 0.9, 1.12, 1.75, 1.97].forEach(function (off, idx) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = "sine";
        var t = now + off;
        o.frequency.setValueAtTime(idx % 2 === 0 ? 78 : 62, t);
        o.frequency.exponentialRampToValueAtTime(34, t + 0.16);
        g.gain.setValueAtTime(0.45, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        o.connect(g); g.connect(master);
        o.start(t); o.stop(t + 0.2);
      });
      return;
    }

    if (id === "thunder") {
      var src = ac.createBufferSource();
      src.buffer = makeNoiseBuffer(ac, 2.6);
      var flt = ac.createBiquadFilter();
      flt.type = "lowpass";
      flt.frequency.setValueAtTime(420, now);
      flt.frequency.exponentialRampToValueAtTime(85, now + 2.4);
      var g = ac.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.65, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
      src.connect(flt); flt.connect(g); g.connect(master);
      src.start(now); src.stop(now + 2.6);
      return;
    }

    if (id === "whisper") {
      var src2 = ac.createBufferSource();
      src2.buffer = makeNoiseBuffer(ac, 1.8);
      var bp = ac.createBiquadFilter();
      bp.type = "bandpass"; bp.Q.value = 5;
      bp.frequency.setValueAtTime(1400, now);
      bp.frequency.linearRampToValueAtTime(750, now + 0.9);
      bp.frequency.linearRampToValueAtTime(1600, now + 1.7);
      var g2 = ac.createGain();
      g2.gain.setValueAtTime(0.001, now);
      g2.gain.linearRampToValueAtTime(0.28, now + 0.4);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 1.75);
      src2.connect(bp); bp.connect(g2); g2.connect(master);
      src2.start(now); src2.stop(now + 1.8);
      return;
    }

    if (id === "bell") {
      [523.25, 783.99, 1046.5].forEach(function (f, i) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.2 / (i + 1), now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
        o.connect(g); g.connect(master);
        o.start(now); o.stop(now + 1.15);
      });
      return;
    }

    if (id === "drone_dark" || id === "drone_rain") {
      stopAmbient();
      var gain = ac.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(bgmVol * 0.35, now + 1.2);
      gain.connect(ac.destination);
      var nodes = [];
      if (id === "drone_dark") {
        [55, 55.7, 82.4].forEach(function (f) {
          var o = ac.createOscillator();
          o.type = "sine"; o.frequency.value = f;
          o.connect(gain); o.start(now); nodes.push(o);
        });
      } else {
        var nsrc = ac.createBufferSource();
        nsrc.buffer = makeNoiseBuffer(ac, 3);
        nsrc.loop = true;
        var lp = ac.createBiquadFilter();
        lp.type = "bandpass"; lp.frequency.value = 950; lp.Q.value = 0.6;
        nsrc.connect(lp); lp.connect(gain); nsrc.start(now); nodes.push(nsrc);
      }
      activeDrone = {
        id: id,
        gain: gain,
        stop: function () {
          try {
            var t = ac.currentTime;
            gain.gain.cancelScheduledValues(t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.5);
            setTimeout(function () { nodes.forEach(function (n) { try { n.stop(); } catch (e) {} }); }, 550);
          } catch (e) {}
        }
      };
      currentBgm = { id: id, name: id === "drone_dark" ? "幽暗嗡鸣" : "深夜雨声", playing: true, loop: true };
      notify();
    }
  }

  function stopBgm() {
    stopAmbient();
    if (bgmAudio) {
      try { bgmAudio.pause(); bgmAudio.currentTime = 0; } catch (e) {}
      bgmAudio = null;
    }
    currentBgm = { id: "", name: "", playing: false, loop: true };
    notify();
  }

  function playUrl(id, name, url, loop) {
    stopBgm();
    var a = new Audio(url);
    a.loop = !!loop;
    a.volume = muted ? 0 : bgmVol;
    bgmAudio = a;
    currentBgm = { id: id, name: name || "自定义音轨", playing: true, loop: a.loop };
    a.onended = function () {
      if (!a.loop) { currentBgm.playing = false; notify(); }
    };
    a.play().catch(function () {});
    notify();
  }

  function setTrackLoop(id, loop) {
    var next = !!loop;
    var found = null;
    for (var i = 0; i < tracks.length; i++) {
      if (tracks[i] && tracks[i].id === id) {
        tracks[i].loop = next;
        found = tracks[i];
        break;
      }
    }
    if (currentBgm.playing && currentBgm.id === id) {
      currentBgm.loop = next;
      if (bgmAudio) bgmAudio.loop = next;
    }
    notify();
    return found;
  }

  function setCurrentLoop(id, loop) {
    if (!currentBgm.playing || (id && currentBgm.id !== id)) return false;
    var next = !!loop;
    currentBgm.loop = next;
    if (bgmAudio) bgmAudio.loop = next;
    notify();
    return true;
  }

  function removeTrack(id) {
    var wasPlaying = currentBgm.playing && currentBgm.id === id;
    tracks = tracks.filter(function (t) { return !t || t.id !== id; });
    if (wasPlaying) stopBgm();
    else notify();
    return wasPlaying;
  }

  function setMute(m) {
    muted = !!m;
    if (bgmAudio) bgmAudio.volume = muted ? 0 : bgmVol;
    if (activeDrone && activeDrone.gain && ctx) {
      activeDrone.gain.gain.setValueAtTime(muted ? 0 : bgmVol * 0.35, ctx.currentTime);
    }
    notify();
  }

  function setVolume(v) {
    bgmVol = Math.max(0, Math.min(1, +v || 0));
    sfxVol = Math.max(0, Math.min(1, bgmVol + 0.15));
    if (bgmAudio) bgmAudio.volume = muted ? 0 : bgmVol;
    if (activeDrone && activeDrone.gain && ctx) {
      activeDrone.gain.gain.setValueAtTime(muted ? 0 : bgmVol * 0.35, ctx.currentTime);
    }
    notify();
  }

  function notify() { if (typeof onChangeCb === "function") onChangeCb(); }

  var api = {
    BUILTIN_SFX: BUILTIN_SFX,
    AUTO_SFX_RULES: AUTO_SFX_RULES,
    normalizeAutoSfx: normalizeAutoSfx,
    resolveAutoSfxForLog: resolveAutoSfxForLog,
    get tracks() { return tracks; },
    set tracks(v) { tracks = v || []; notify(); },
    get currentBgm() { return currentBgm; },
    get muted() { return muted; },
    get volume() { return bgmVol; },
    onChange: function (fn) { onChangeCb = fn; },
    playBuiltin: playBuiltin,
    playUrl: playUrl,
    stopBgm: stopBgm,
    setTrackLoop: setTrackLoop,
    setCurrentLoop: setCurrentLoop,
    removeTrack: removeTrack,
    setMute: setMute,
    setVolume: setVolume
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.COC_AUDIO = api;
})(typeof window !== "undefined" ? window : globalThis);
