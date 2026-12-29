/* ============================================================
   qr-lite.js — Zero-dependency offline QR Code generator (ISO/IEC 18004)
   Byte mode, Error Correction Level M, Versions 1..8 (up to 152 UTF-8 bytes)
   Exports: window.COC_QR (browser) / module.exports (Node tests)
   ============================================================ */
(function (root) {
  "use strict";

  // Version 1..8 tables for Error Correction Level M:
  // [version, size, totalDataBytes, ecPerBlock, [[blockCount, dataPerBlock], ...], alignCenters]
  var VERSIONS_M = [
    null,
    [1, 21, 16, 10, [[1, 16]], []],
    [2, 25, 28, 16, [[1, 28]], [6, 18]],
    [3, 29, 44, 26, [[1, 44]], [6, 22]],
    [4, 33, 64, 18, [[2, 32]], [6, 26]],
    [5, 37, 86, 24, [[2, 43]], [6, 30]],
    [6, 41, 108, 16, [[4, 27]], [6, 34]],
    [7, 45, 124, 18, [[4, 31]], [6, 22, 38]],
    [8, 49, 154, 22, [[2, 38], [2, 39]], [6, 24, 42]]
  ];

  // GF(256) arithmetic (primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 = 0x11d)
  var EXP = new Uint8Array(512);
  var LOG = new Uint8Array(256);
  (function initGF() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function gfMul(a, b) {
    return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    var poly = [1];
    for (var i = 0; i < degree; i++) {
      var next = new Array(poly.length + 1).fill(0);
      var factor = EXP[i];
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsCompute(data, ecLen) {
    var gen = rsGenerator(ecLen);
    var res = new Array(ecLen).fill(0);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ res.shift();
      res.push(0);
      if (factor !== 0) {
        for (var j = 0; j < ecLen; j++) {
          res[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return res;
  }

  function utf8Bytes(str) {
    var s = String(str == null ? "" : str);
    if (typeof TextEncoder !== "undefined") {
      return Array.prototype.slice.call(new TextEncoder().encode(s));
    }
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) { out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f)); }
      else { out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f)); }
    }
    return out;
  }

  function formatBitsM(mask) {
    // EC level M = 00 (2 bits), mask = 3 bits -> 5-bit data
    var data = (0 << 3) | (mask & 7);
    var rem = data;
    for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }

  function versionBits(ver) {
    var rem = ver;
    for (var i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    return (ver << 12) | rem;
  }

  function encodeData(bytes, vInfo) {
    var totalData = vInfo[2];
    var ecLen = vInfo[3];
    var groups = vInfo[4];
    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    }
    // Mode indicator: Byte mode (0100), char count: 8 bits (for v1..v9)
    pushBits(0x4, 4);
    pushBits(bytes.length, 8);
    for (var i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
    // Terminator (up to 4 zero bits)
    var capBits = totalData * 8;
    var term = Math.min(4, capBits - bits.length);
    pushBits(0, term);
    while (bits.length % 8 !== 0) bits.push(0);
    var codewords = [];
    for (var b = 0; b < bits.length; b += 8) {
      var byte = 0;
      for (var k = 0; k < 8; k++) byte = (byte << 1) | bits[b + k];
      codewords.push(byte);
    }
    var pad = [0xec, 0x11];
    var pi = 0;
    while (codewords.length < totalData) {
      codewords.push(pad[pi & 1]);
      pi++;
    }
    // Split into RS blocks and interleave
    var dataBlocks = [], ecBlocks = [];
    var offset = 0;
    for (var g = 0; g < groups.length; g++) {
      var cnt = groups[g][0], dLen = groups[g][1];
      for (var c = 0; c < cnt; c++) {
        var blk = codewords.slice(offset, offset + dLen);
        offset += dLen;
        dataBlocks.push(blk);
        ecBlocks.push(rsCompute(blk, ecLen));
      }
    }
    var out = [];
    var maxD = 0;
    for (var m = 0; m < dataBlocks.length; m++) if (dataBlocks[m].length > maxD) maxD = dataBlocks[m].length;
    for (var di = 0; di < maxD; di++) {
      for (var bi = 0; bi < dataBlocks.length; bi++) {
        if (di < dataBlocks[bi].length) out.push(dataBlocks[bi][di]);
      }
    }
    for (var ei = 0; ei < ecLen; ei++) {
      for (var bj = 0; bj < ecBlocks.length; bj++) out.push(ecBlocks[bj][ei]);
    }
    return out;
  }

  function makeBaseMatrix(vInfo) {
    var ver = vInfo[0], size = vInfo[1], aligns = vInfo[5];
    var mods = [], isFunc = [];
    for (var y = 0; y < size; y++) {
      mods.push(new Uint8Array(size));
      isFunc.push(new Uint8Array(size));
    }
    function setFunc(x, y, dark) {
      if (x < 0 || y < 0 || x >= size || y >= size) return;
      mods[y][x] = dark ? 1 : 0;
      isFunc[y][x] = 1;
    }
    function drawFinder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) {
        for (var dx = -4; dx <= 4; dx++) {
          var dist = Math.max(Math.abs(dx), Math.abs(dy));
          setFunc(cx + dx, cy + dy, dist !== 2 && dist !== 4);
        }
      }
    }
    drawFinder(3, 3);
    drawFinder(size - 4, 3);
    drawFinder(3, size - 4);
    // Timing patterns
    for (var i = 0; i < size; i++) {
      if (!isFunc[6][i]) setFunc(i, 6, i % 2 === 0);
      if (!isFunc[i][6]) setFunc(6, i, i % 2 === 0);
    }
    // Alignment patterns
    for (var ai = 0; ai < aligns.length; ai++) {
      for (var aj = 0; aj < aligns.length; aj++) {
        var ax = aligns[ai], ay = aligns[aj];
        if ((ai === 0 && aj === 0) || (ai === 0 && aj === aligns.length - 1) || (ai === aligns.length - 1 && aj === 0)) continue;
        for (var dy2 = -2; dy2 <= 2; dy2++) {
          for (var dx2 = -2; dx2 <= 2; dx2++) {
            setFunc(ax + dx2, ay + dy2, Math.max(Math.abs(dx2), Math.abs(dy2)) !== 1);
          }
        }
      }
    }
    // Reserve format info & dark module
    for (var f = 0; f <= 8; f++) {
      if (!isFunc[8][f]) setFunc(f, 8, false);
      if (!isFunc[f][8]) setFunc(8, f, false);
    }
    for (var f2 = 0; f2 < 8; f2++) {
      setFunc(size - 1 - f2, 8, false);
      setFunc(8, size - 1 - f2, false);
    }
    setFunc(8, size - 8, true);
    // Version info for v >= 7
    if (ver >= 7) {
      var vb = versionBits(ver);
      for (var k = 0; k < 18; k++) {
        var dark = ((vb >> k) & 1) !== 0;
        var a = size - 11 + (k % 3);
        var b = Math.floor(k / 3);
        setFunc(a, b, dark);
        setFunc(b, a, dark);
      }
    }
    return { mods: mods, isFunc: isFunc, size: size };
  }

  function placeCodewords(base, codewords) {
    var size = base.size, mods = base.mods, isFunc = base.isFunc;
    var bitIdx = 0;
    var totalBits = codewords.length * 8;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      var upward = (((right + 1) & 2) === 0);
      for (var step = 0; step < size; step++) {
        var y = upward ? (size - 1 - step) : step;
        for (var j = 0; j < 2; j++) {
          var x = right - j;
          if (isFunc[y][x]) continue;
          var dark = false;
          if (bitIdx < totalBits) {
            dark = (((codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) !== 0);
            bitIdx++;
          }
          mods[y][x] = dark ? 1 : 0;
        }
      }
    }
  }

  function applyMaskAndFormat(base, mask) {
    var size = base.size;
    var out = [];
    for (var y = 0; y < size; y++) {
      var row = new Uint8Array(base.mods[y]);
      for (var x = 0; x < size; x++) {
        if (base.isFunc[y][x]) continue;
        var inv = false;
        if (mask === 0) inv = ((x + y) % 2 === 0);
        else if (mask === 1) inv = (y % 2 === 0);
        else if (mask === 2) inv = (x % 3 === 0);
        else if (mask === 3) inv = ((x + y) % 3 === 0);
        else if (mask === 4) inv = ((Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0);
        else if (mask === 5) inv = (((x * y) % 2) + ((x * y) % 3) === 0);
        else if (mask === 6) inv = ((((x * y) % 2) + ((x * y) % 3)) % 2 === 0);
        else inv = ((((x + y) % 2) + ((x * y) % 3)) % 2 === 0);
        if (inv) row[x] ^= 1;
      }
      out.push(row);
    }
    var bits = formatBitsM(mask);
    // First copy (around top-left)
    for (var i = 0; i <= 5; i++) out[i][8] = (bits >> i) & 1;
    out[7][8] = (bits >> 6) & 1;
    out[8][8] = (bits >> 7) & 1;
    out[8][7] = (bits >> 8) & 1;
    for (var j = 9; j < 15; j++) out[8][14 - j] = (bits >> j) & 1;
    // Second copy (top-right & bottom-left)
    for (var k = 0; k < 8; k++) out[8][size - 1 - k] = (bits >> k) & 1;
    for (var m = 8; m < 15; m++) out[size - 15 + m][8] = (bits >> m) & 1;
    out[size - 8][8] = 1;
    return out;
  }

  function penaltyScore(mods) {
    var size = mods.length, score = 0;
    // Rule 1: adjacent modules in row/col
    for (var y = 0; y < size; y++) {
      var runColor = mods[y][0], runLen = 1;
      for (var x = 1; x < size; x++) {
        if (mods[y][x] === runColor) { runLen++; }
        else { if (runLen >= 5) score += 3 + (runLen - 5); runColor = mods[y][x]; runLen = 1; }
      }
      if (runLen >= 5) score += 3 + (runLen - 5);
    }
    for (var x2 = 0; x2 < size; x2++) {
      var rc = mods[0][x2], rl = 1;
      for (var y2 = 1; y2 < size; y2++) {
        if (mods[y2][x2] === rc) { rl++; }
        else { if (rl >= 5) score += 3 + (rl - 5); rc = mods[y2][x2]; rl = 1; }
      }
      if (rl >= 5) score += 3 + (rl - 5);
    }
    // Rule 2: 2x2 blocks
    for (var y3 = 0; y3 < size - 1; y3++) {
      for (var x3 = 0; x3 < size - 1; x3++) {
        var c = mods[y3][x3];
        if (c === mods[y3][x3 + 1] && c === mods[y3 + 1][x3] && c === mods[y3 + 1][x3 + 1]) score += 3;
      }
    }
    // Rule 4: dark ratio balance
    var dark = 0;
    for (var y4 = 0; y4 < size; y4++) for (var x4 = 0; x4 < size; x4++) if (mods[y4][x4]) dark++;
    var k = Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size));
    score += k * 10;
    return score;
  }

  function encode(text) {
    var bytes = utf8Bytes(text);
    // Reserve 2 bytes for 4-bit mode + 8-bit length + 4-bit terminator -> need bytes.length + 2 <= totalData
    var vInfo = null;
    for (var v = 1; v < VERSIONS_M.length; v++) {
      if (bytes.length + 2 <= VERSIONS_M[v][2]) { vInfo = VERSIONS_M[v]; break; }
    }
    if (!vInfo) throw new Error("QR text too long (max 152 UTF-8 bytes)");
    var codewords = encodeData(bytes, vInfo);
    var base = makeBaseMatrix(vInfo);
    placeCodewords(base, codewords);
    var best = null, bestScore = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      var cand = applyMaskAndFormat(base, mask);
      var sc = penaltyScore(cand);
      if (sc < bestScore) { bestScore = sc; best = cand; }
    }
    return { version: vInfo[0], size: vInfo[1], modules: best };
  }

  function drawToCanvas(canvas, text, opts) {
    opts = opts || {};
    var qr = encode(text);
    var quiet = opts.quiet != null ? opts.quiet : 4;
    var total = qr.size + quiet * 2;
    var pxSize = opts.size || 240;
    var scale = Math.max(2, Math.floor(pxSize / total));
    var actual = total * scale;
    canvas.width = actual;
    canvas.height = actual;
    canvas.style.width = actual + "px";
    canvas.style.height = actual + "px";
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = opts.bg || "#ffffff";
    ctx.fillRect(0, 0, actual, actual);
    ctx.fillStyle = opts.fg || "#111111";
    for (var y = 0; y < qr.size; y++) {
      for (var x = 0; x < qr.size; x++) {
        if (qr.modules[y][x]) ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
      }
    }
    return qr;
  }

  var api = { encode: encode, drawToCanvas: drawToCanvas };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.COC_QR = api;
})(typeof window !== "undefined" ? window : globalThis);
