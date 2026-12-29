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

  /* ---- 6-Track Procedural Cthulhu Ambience Soundscape Mixer ---- */
  var AMBIENCE_TRACKS = [
    { id: "rain",    label: "🌧 深夜暴雨" },
    { id: "fire",    label: "🔥 壁炉火苗" },
    { id: "clock",   label: "🕰 老钟滴答" },
    { id: "thunder", label: "⛈ 远处闷雷" },
    { id: "drip",    label: "💧 地下室滴水" },
    { id: "drone",   label: "🌫 诡异低频" }
  ];

  var AMBIENCE_PRESETS = [
    { id: "manor",    label: "🏔 暴雪山庄",   levels: { rain: 0.55, fire: 0.72, clock: 0.35, thunder: 0, drip: 0, drone: 0 } },
    { id: "church",   label: "⛪ 雨夜旧教堂", levels: { rain: 0.75, fire: 0, clock: 0, thunder: 0.55, drip: 0, drone: 0.32 } },
    { id: "basement", label: "🕳 地下室",     levels: { rain: 0, fire: 0, clock: 0, thunder: 0, drip: 0.72, drone: 0.56 } },
    { id: "altar",    label: "🔮 邪教祭坛",   levels: { rain: 0, fire: 0.45, clock: 0, thunder: 0.42, drip: 0, drone: 0.82 } },
    { id: "off",      label: "🔇 全部静音",   levels: { rain: 0, fire: 0, clock: 0, thunder: 0, drip: 0, drone: 0 } }
  ];

  var VOICE_FILTERS = [
    { id: "phonograph", label: "📻 老式留声机", desc: "黑胶炒豆底噪 + 复古中频窄带" },
    { id: "radio",      label: "📡 故障无线电", desc: "强烈对讲机失真 + 电流沙沙杂音" },
    { id: "abyss",      label: "👁 深渊回声",   desc: "阴冷暗哑低通 + 多重幽邃回响" }
  ];

  var ambienceLevels = { rain: 0, fire: 0, clock: 0, thunder: 0, drip: 0, drone: 0 };
  var ambienceNodes = {}; // id -> { gain, stop() }

  function normalizeAmbienceLevels(raw) {
    var src = (raw && typeof raw === "object") ? raw : {};
    var out = {};
    AMBIENCE_TRACKS.forEach(function (t) {
      var v = Number(src[t.id]);
      if (!isFinite(v) || v < 0) v = 0;
      if (v > 1) v = 1;
      out[t.id] = Math.round(v * 100) / 100;
    });
    return out;
  }

  function ambienceActiveCount() {
    var n = 0;
    AMBIENCE_TRACKS.forEach(function (t) { if ((ambienceLevels[t.id] || 0) > 0.01) n += 1; });
    return n;
  }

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

  function stopAmbienceChannel(id) {
    var ch = ambienceNodes[id];
    if (!ch) return;
    delete ambienceNodes[id];
    try { ch.stop(); } catch (e) {}
  }

  function startAmbienceChannel(id, level) {
    var ac = ensureCtx();
    if (!ac) return;
    var targetGain = muted ? 0 : (level * bgmVol * 0.55);
    if (ambienceNodes[id]) {
      try {
        var now0 = ac.currentTime;
        ambienceNodes[id].gain.gain.cancelScheduledValues(now0);
        ambienceNodes[id].gain.gain.setTargetAtTime(targetGain, now0, 0.14);
      } catch (e) {}
      return;
    }
    var now = ac.currentTime;
    var gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.0001, targetGain), now + 0.5);
    gain.connect(ac.destination);

    var stopFns = [];
    if (id === "rain") {
      var nsrc = ac.createBufferSource();
      nsrc.buffer = makeNoiseBuffer(ac, 3);
      nsrc.loop = true;
      var bp = ac.createBiquadFilter();
      bp.type = "bandpass"; bp.frequency.value = 1150; bp.Q.value = 0.55;
      nsrc.connect(bp); bp.connect(gain); nsrc.start(now);
      stopFns.push(function () { try { nsrc.stop(); } catch (e) {} });
    } else if (id === "fire") {
      var rsrc = ac.createBufferSource();
      rsrc.buffer = makeNoiseBuffer(ac, 3);
      rsrc.loop = true;
      var lp = ac.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 190;
      var rg = ac.createGain(); rg.gain.value = 0.7;
      rsrc.connect(lp); lp.connect(rg); rg.connect(gain); rsrc.start(now);
      stopFns.push(function () { try { rsrc.stop(); } catch (e) {} });
      var fireTimer = setInterval(function () {
        if (!ctx || muted || !ambienceNodes.fire) return;
        if (Math.random() > 0.55) return;
        var t = ctx.currentTime;
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "triangle";
        o.frequency.setValueAtTime(900 + Math.random() * 1800, t);
        o.frequency.exponentialRampToValueAtTime(180, t + 0.03);
        g.gain.setValueAtTime(0.28 + Math.random() * 0.2, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
        o.connect(g); g.connect(gain); o.start(t); o.stop(t + 0.04);
      }, 170);
      stopFns.push(function () { clearInterval(fireTimer); });
    } else if (id === "clock") {
      var tickPhase = 0;
      var clkTimer = setInterval(function () {
        if (!ctx || muted || !ambienceNodes.clock) return;
        var t = ctx.currentTime;
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "triangle";
        var f = (tickPhase++ % 2 === 0) ? 1050 : 820;
        o.frequency.setValueAtTime(f, t);
        o.frequency.exponentialRampToValueAtTime(f * 0.35, t + 0.035);
        g.gain.setValueAtTime(0.45, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
        o.connect(g); g.connect(gain); o.start(t); o.stop(t + 0.045);
      }, 1000);
      stopFns.push(function () { clearInterval(clkTimer); });
    } else if (id === "thunder") {
      var rumble = ac.createBufferSource();
      rumble.buffer = makeNoiseBuffer(ac, 4);
      rumble.loop = true;
      var rlp = ac.createBiquadFilter(); rlp.type = "lowpass"; rlp.frequency.value = 95;
      var rgg = ac.createGain(); rgg.gain.value = 0.45;
      rumble.connect(rlp); rlp.connect(rgg); rgg.connect(gain); rumble.start(now);
      stopFns.push(function () { try { rumble.stop(); } catch (e) {} });
      var thTimer = setInterval(function () {
        if (!ctx || muted || !ambienceNodes.thunder) return;
        if (Math.random() > 0.35) return;
        var t = ctx.currentTime;
        var s = ctx.createBufferSource(); s.buffer = makeNoiseBuffer(ctx, 2.4);
        var flt = ctx.createBiquadFilter(); flt.type = "lowpass";
        flt.frequency.setValueAtTime(340, t); flt.frequency.exponentialRampToValueAtTime(65, t + 2.2);
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.75, t + 0.14);
        g.gain.exponentialRampToValueAtTime(0.001, t + 2.35);
        s.connect(flt); flt.connect(g); g.connect(gain); s.start(t); s.stop(t + 2.4);
      }, 3800);
      stopFns.push(function () { clearInterval(thTimer); });
    } else if (id === "drip") {
      var drTimer = setInterval(function () {
        if (!ctx || muted || !ambienceNodes.drip) return;
        if (Math.random() > 0.6) return;
        var t = ctx.currentTime;
        [0, 0.22].forEach(function (off, idx) {
          var o = ctx.createOscillator(), g = ctx.createGain();
          o.type = "sine";
          var base = 760 + Math.random() * 520;
          o.frequency.setValueAtTime(base, t + off);
          o.frequency.exponentialRampToValueAtTime(base * 1.48, t + off + 0.08);
          g.gain.setValueAtTime(idx === 0 ? 0.36 : 0.12, t + off);
          g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.14);
          o.connect(g); g.connect(gain); o.start(t + off); o.stop(t + off + 0.15);
        });
      }, 1350);
      stopFns.push(function () { clearInterval(drTimer); });
    } else if (id === "drone") {
      [55, 55.8, 82.41].forEach(function (f) {
        var o = ac.createOscillator();
        o.type = "sine"; o.frequency.value = f;
        o.connect(gain); o.start(now);
        stopFns.push(function () { try { o.stop(); } catch (e) {} });
      });
    }

    ambienceNodes[id] = {
      gain: gain,
      stop: function () {
        try {
          if (ctx) {
            var t = ctx.currentTime;
            gain.gain.cancelScheduledValues(t);
            gain.gain.linearRampToValueAtTime(0.0001, t + 0.35);
          }
        } catch (e) {}
        setTimeout(function () {
          stopFns.forEach(function (fn) { try { fn(); } catch (e) {} });
          try { gain.disconnect(); } catch (e) {}
        }, 380);
      }
    };
  }

  function applyAmbienceVolumes() {
    AMBIENCE_TRACKS.forEach(function (t) {
      var lvl = ambienceLevels[t.id] || 0;
      if (lvl <= 0.01) stopAmbienceChannel(t.id);
      else startAmbienceChannel(t.id, lvl);
    });
  }

  function setAmbienceLevel(id, level, silent) {
    var v = Math.max(0, Math.min(1, Number(level) || 0));
    ambienceLevels[id] = Math.round(v * 100) / 100;
    if (ambienceLevels[id] <= 0.01) stopAmbienceChannel(id);
    else startAmbienceChannel(id, ambienceLevels[id]);
    if (!silent) notify();
  }

  function setAmbienceLevels(map) {
    ambienceLevels = normalizeAmbienceLevels(map);
    applyAmbienceVolumes();
    notify();
  }

  function stopAmbience() {
    AMBIENCE_TRACKS.forEach(function (t) {
      ambienceLevels[t.id] = 0;
      stopAmbienceChannel(t.id);
    });
    notify();
  }

  /* ---- Vintage Phonograph / Broken Radio Voice Filter & WAV Encoder ---- */
  function encodeWavBytes(samples, sampleRate) {
    var numSamples = samples.length;
    var buffer = new ArrayBuffer(44 + numSamples * 2);
    var view = new DataView(buffer);
    function writeStr(off, s) { for (var i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); }
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, numSamples * 2, true);
    var offset = 44;
    for (var i = 0; i < numSamples; i++) {
      var s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      offset += 2;
    }
    return new Uint8Array(buffer);
  }

  function bytesToBase64(bytes) {
    if (typeof Buffer !== "undefined") return Buffer.from(bytes).toString("base64");
    var bin = "";
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function makeDistortionCurve(amount) {
    var k = amount || 40, n = 44100, curve = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var x = (i * 2) / n - 1;
      curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  function processVoiceFilter(blob, filterId) {
    var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    var ac = ensureCtx();
    if (!OAC || !ac || !blob) return Promise.reject(new Error("当前浏览器不支持离线音频滤镜"));
    return blob.arrayBuffer().then(function (arr) {
      return ac.decodeAudioData(arr);
    }).then(function (decoded) {
      var targetRate = 22050;
      var extraTail = filterId === "abyss" ? 0.85 : 0.2;
      var totalSamples = Math.max(1, Math.ceil((decoded.duration + extraTail) * targetRate));
      var off = new OAC(1, totalSamples, targetRate);

      var src = off.createBufferSource();
      src.buffer = decoded;
      if (filterId === "abyss") src.playbackRate.value = 0.88;

      var hp = off.createBiquadFilter();
      var lp = off.createBiquadFilter();
      var shaper = off.createWaveShaper();
      var voiceGain = off.createGain();

      if (filterId === "radio") {
        hp.type = "highpass"; hp.frequency.value = 520;
        lp.type = "lowpass"; lp.frequency.value = 2150;
        shaper.curve = makeDistortionCurve(70);
        voiceGain.gain.value = 1.25;
      } else if (filterId === "abyss") {
        hp.type = "highpass"; hp.frequency.value = 110;
        lp.type = "lowpass"; lp.frequency.value = 1450;
        shaper.curve = makeDistortionCurve(15);
        voiceGain.gain.value = 1.1;
      } else {
        // phonograph
        hp.type = "highpass"; hp.frequency.value = 380;
        lp.type = "lowpass"; lp.frequency.value = 2650;
        shaper.curve = makeDistortionCurve(28);
        voiceGain.gain.value = 1.2;
      }

      src.connect(hp);
      hp.connect(lp);
      lp.connect(shaper);
      shaper.connect(voiceGain);
      voiceGain.connect(off.destination);

      if (filterId === "abyss") {
        [0.24, 0.48].forEach(function (delaySec, idx) {
          var d = off.createDelay(1.0);
          d.delayTime.value = delaySec;
          var dg = off.createGain();
          dg.gain.value = idx === 0 ? 0.45 : 0.22;
          voiceGain.connect(d);
          d.connect(dg);
          dg.connect(off.destination);
        });
      }

      // Add vintage vinyl crackle or radio static bed
      if (filterId === "phonograph" || filterId === "radio") {
        var nBuf = off.createBuffer(1, totalSamples, targetRate);
        var nd = nBuf.getChannelData(0);
        for (var i = 0; i < totalSamples; i++) {
          var baseNoise = (Math.random() * 2 - 1) * (filterId === "radio" ? 0.055 : 0.025);
          var pop = (filterId === "phonograph" && Math.random() < 0.0014) ? ((Math.random() * 2 - 1) * 0.45) : 0;
          var burst = (filterId === "radio" && Math.random() < 0.0009) ? ((Math.random() * 2 - 1) * 0.35) : 0;
          nd[i] = baseNoise + pop + burst;
        }
        var nSrc = off.createBufferSource();
        nSrc.buffer = nBuf;
        var nFlt = off.createBiquadFilter();
        nFlt.type = "bandpass"; nFlt.frequency.value = filterId === "radio" ? 1600 : 2100;
        nSrc.connect(nFlt);
        nFlt.connect(off.destination);
        nSrc.start(0);
      }

      src.start(0);
      return off.startRendering();
    }).then(function (rendered) {
      var samples = rendered.getChannelData(0);
      var wavBytes = encodeWavBytes(samples, rendered.sampleRate);
      return {
        base64: bytesToBase64(wavBytes),
        mime: "audio/wav",
        size: wavBytes.length,
        durationSec: Math.round(rendered.duration * 10) / 10
      };
    });
  }

  function stopBgm() {
    stopAmbient();
    stopAmbience();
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
    applyAmbienceVolumes();
    notify();
  }

  function setVolume(v) {
    bgmVol = Math.max(0, Math.min(1, +v || 0));
    sfxVol = Math.max(0, Math.min(1, bgmVol + 0.15));
    if (bgmAudio) bgmAudio.volume = muted ? 0 : bgmVol;
    if (activeDrone && activeDrone.gain && ctx) {
      activeDrone.gain.gain.setValueAtTime(muted ? 0 : bgmVol * 0.35, ctx.currentTime);
    }
    applyAmbienceVolumes();
    notify();
  }

  function notify() { if (typeof onChangeCb === "function") onChangeCb(); }

  var api = {
    BUILTIN_SFX: BUILTIN_SFX,
    AUTO_SFX_RULES: AUTO_SFX_RULES,
    AMBIENCE_TRACKS: AMBIENCE_TRACKS,
    AMBIENCE_PRESETS: AMBIENCE_PRESETS,
    VOICE_FILTERS: VOICE_FILTERS,
    normalizeAutoSfx: normalizeAutoSfx,
    resolveAutoSfxForLog: resolveAutoSfxForLog,
    normalizeAmbienceLevels: normalizeAmbienceLevels,
    encodeWavBytes: encodeWavBytes,
    processVoiceFilter: processVoiceFilter,
    get tracks() { return tracks; },
    set tracks(v) { tracks = v || []; notify(); },
    get currentBgm() { return currentBgm; },
    get ambienceLevels() { return Object.assign({}, ambienceLevels); },
    get ambienceActiveCount() { return ambienceActiveCount(); },
    get muted() { return muted; },
    get volume() { return bgmVol; },
    onChange: function (fn) { onChangeCb = fn; },
    playBuiltin: playBuiltin,
    playUrl: playUrl,
    stopBgm: stopBgm,
    setAmbienceLevel: setAmbienceLevel,
    setAmbienceLevels: setAmbienceLevels,
    stopAmbience: stopAmbience,
    setTrackLoop: setTrackLoop,
    setCurrentLoop: setCurrentLoop,
    removeTrack: removeTrack,
    setMute: setMute,
    setVolume: setVolume
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.COC_AUDIO = api;
})(typeof window !== "undefined" ? window : globalThis);
