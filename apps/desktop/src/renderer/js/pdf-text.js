/* ============================================================
   Lightweight Pure-JS PDF Text Extractor (zero dependencies)
   - Decompresses FlateDecode streams via Web DecompressionStream
   - Parses ToUnicode CMap mappings (beginbfchar / beginbfrange)
   - Extracts BT..ET text runs (Tj, TJ, ', ") into readable paragraphs
   So KP can search PDF modules and select passages into clues/locs/NPCs.
   ============================================================ */
(function (root) {
  "use strict";

  function streamToBytes(stream) {
    return new Promise(function (resolve, reject) {
      var rd = stream.getReader(), chunks = [], len = 0;
      (function step() {
        rd.read().then(function (r) {
          if (r.done) {
            var out = new Uint8Array(len), o = 0;
            chunks.forEach(function (c) { out.set(c, o); o += c.length; });
            resolve(out);
          } else {
            chunks.push(r.value); len += r.value.length; step();
          }
        }).catch(reject);
      })();
    });
  }

  function inflate(bytes) {
    if (typeof DecompressionStream !== "function") return Promise.resolve(null);
    return streamToBytes(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")))
      .catch(function () {
        return streamToBytes(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")));
      }).catch(function () { return null; });
  }

  function bytesToLatin1(u) {
    var parts = [], step = 32768;
    for (var i = 0; i < u.length; i += step) {
      parts.push(String.fromCharCode.apply(null, u.subarray(i, Math.min(u.length, i + step))));
    }
    return parts.join("");
  }

  function hexToUnicode(hex) {
    var clean = hex.replace(/\s+/g, "");
    if (clean.length % 2 !== 0) clean += "0";
    var out = "";
    if (clean.length >= 4 && clean.length % 4 === 0) {
      for (var i = 0; i < clean.length; i += 4) {
        var cp = parseInt(clean.slice(i, i + 4), 16);
        if (cp > 0) out += String.fromCharCode(cp);
      }
      return out;
    }
    for (var j = 0; j < clean.length; j += 2) {
      out += String.fromCharCode(parseInt(clean.slice(j, j + 2), 16));
    }
    return out;
  }

  function parseCMap(text, map) {
    var m;
    var bfchar = /beginbfchar([\s\S]*?)endbfchar/g;
    while ((m = bfchar.exec(text))) {
      var pair = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g, p;
      while ((p = pair.exec(m[1]))) {
        map[p[1].toUpperCase()] = hexToUnicode(p[2]);
      }
    }
    var bfrange = /beginbfrange([\s\S]*?)endbfrange/g;
    while ((m = bfrange.exec(text))) {
      var rng = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]+)>|\[([^\]]+)\])/g, r;
      while ((r = rng.exec(m[1]))) {
        var s = parseInt(r[1], 16), e = parseInt(r[2], 16), w = r[1].length;
        if (e - s > 4096) continue;
        if (r[3]) {
          var dst = parseInt(r[3], 16);
          for (var c = s; c <= e; c++) {
            var k = c.toString(16).toUpperCase().padStart(w, "0");
            map[k] = String.fromCharCode(dst + (c - s));
          }
        } else if (r[4]) {
          var arr = r[4].match(/<([0-9a-fA-F]+)>/g) || [];
          for (var i = 0; i < arr.length && s + i <= e; i++) {
            var k2 = (s + i).toString(16).toUpperCase().padStart(w, "0");
            map[k2] = hexToUnicode(arr[i].slice(1, -1));
          }
        }
      }
    }
  }

  function decodePdfLiteral(str) {
    var out = "";
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (ch === "\\" && i + 1 < str.length) {
        var nx = str[++i];
        if (nx === "n") out += "\n";
        else if (nx === "r") out += "\r";
        else if (nx === "t") out += "\t";
        else if (nx === "b") out += "\b";
        else if (nx === "f") out += "\f";
        else if (nx === "(" || nx === ")" || nx === "\\") out += nx;
        else if (/[0-7]/.test(nx)) {
          var oct = nx;
          if (/[0-7]/.test(str[i + 1] || "")) oct += str[++i];
          if (/[0-7]/.test(str[i + 1] || "")) oct += str[++i];
          out += String.fromCharCode(parseInt(oct, 8));
        } else if (nx === "\r" || nx === "\n") {
          if (nx === "\r" && str[i + 1] === "\n") i++;
        } else out += nx;
      } else out += ch;
    }
    return out;
  }

  function decodeHexString(hex, cmap) {
    var clean = hex.replace(/\s+/g, "").toUpperCase();
    if (!clean) return "";
    if (clean.indexOf("FEFF") === 0) return hexToUnicode(clean.slice(4));
    var out = "";
    if (clean.length % 4 === 0) {
      var hit4 = 0, tmp4 = "";
      for (var i = 0; i < clean.length; i += 4) {
        var k4 = clean.slice(i, i + 4);
        if (cmap[k4]) { tmp4 += cmap[k4]; hit4++; }
        else {
          var cp = parseInt(k4, 16);
          if (cp >= 0x20 && cp < 0xFFFE) tmp4 += String.fromCharCode(cp);
        }
      }
      if (hit4 > 0) return tmp4;
    }
    for (var j = 0; j < clean.length; j += 2) {
      var k2 = clean.slice(j, j + 2);
      if (cmap[k2]) out += cmap[k2];
      else {
        var b = parseInt(k2, 16);
        if (b >= 32 && b < 127) out += String.fromCharCode(b);
      }
    }
    return out;
  }

  function extractFromContent(content, cmap) {
    var lines = [];
    var btRe = /BT([\s\S]*?)ET/g, m;
    while ((m = btRe.exec(content))) {
      var block = m[1], buf = "";
      var i = 0, len = block.length;
      while (i < len) {
        var ch = block[i];
        if (ch === "(") {
          var depth = 1, s = ""; i++;
          while (i < len && depth > 0) {
            if (block[i] === "\\" && i + 1 < len) { s += block[i] + block[i + 1]; i += 2; continue; }
            if (block[i] === "(") depth++;
            else if (block[i] === ")") { depth--; if (depth === 0) { i++; break; } }
            s += block[i++];
          }
          var lit = decodePdfLiteral(s);
          var mapped = "";
          for (var c = 0; c < lit.length; c++) {
            var k2 = lit.charCodeAt(c).toString(16).toUpperCase().padStart(2, "0");
            if (cmap[k2]) mapped += cmap[k2];
            else mapped += lit[c];
          }
          buf += mapped;
        } else if (ch === "<" && block[i + 1] !== "<") {
          var end = block.indexOf(">", i + 1);
          if (end < 0) break;
          buf += decodeHexString(block.slice(i + 1, end), cmap);
          i = end + 1;
        } else if ((ch === "T" && (block[i + 1] === "*" || block[i + 1] === "d" || block[i + 1] === "D")) &&
                   (i === 0 || /\s/.test(block[i - 1])) && (i + 2 >= len || /\s/.test(block[i + 2]))) {
          if (buf.trim()) { lines.push(buf.trim()); buf = ""; }
          i += 2;
        } else {
          i++;
        }
      }
      if (buf.trim()) lines.push(buf.trim());
    }
    return lines;
  }

  function extractPdfText(arrayBuffer) {
    var u = new Uint8Array(arrayBuffer);
    var raw = bytesToLatin1(u);
    var streams = [];
    var re = /<<([\s\S]*?)>>\s*stream\r?\n/g, m;
    while ((m = re.exec(raw))) {
      var dict = m[1];
      var start = re.lastIndex;
      var end = raw.indexOf("endstream", start);
      if (end < 0) break;
      var isFlate = /\/FlateDecode\b/.test(dict);
      var isImage = /\/Subtype\s*\/Image\b/.test(dict);
      if (!isImage) {
        streams.push({ isFlate: isFlate, bytes: u.subarray(start, end) });
      }
      re.lastIndex = end + 9;
    }

    var decoded = [];
    var chain = Promise.resolve();
    streams.forEach(function (st) {
      chain = chain.then(function () {
        if (st.isFlate) {
          return inflate(st.bytes).then(function (out) {
            if (out) decoded.push(bytesToLatin1(out));
          });
        }
        decoded.push(bytesToLatin1(st.bytes));
      });
    });

    return chain.then(function () {
      var cmap = {};
      decoded.forEach(function (txt) {
        if (txt.indexOf("beginbfchar") >= 0 || txt.indexOf("beginbfrange") >= 0) parseCMap(txt, cmap);
      });
      var paras = [];
      decoded.forEach(function (txt) {
        if (txt.indexOf("BT") < 0 || txt.indexOf("ET") < 0) return;
        if (txt.indexOf("beginbfchar") >= 0) return;
        var lines = extractFromContent(txt, cmap);
        lines.forEach(function (ln) {
          var clean = ln.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "").replace(/\s+/g, " ").trim();
          if (!clean) return;
          if (/^[\d\s.\-/]+$/.test(clean) && clean.length <= 6) return;
          var isHeading = clean.length <= 28 && (/^(第[一二三四五六七八九十百0-9]+[章节回幕部分]|[0-9]+[.、]\s*|【.+】)/.test(clean));
          paras.push({ t: clean, h: isHeading });
        });
      });
      return paras;
    });
  }

  var api = { extractPdfText: extractPdfText };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.COC_PDF = api;
})(typeof window !== "undefined" ? window : globalThis);
