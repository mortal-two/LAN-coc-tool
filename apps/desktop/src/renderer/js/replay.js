/* ============================================================
   CoC Replay / Session Report Exporter (HTML & Markdown)
   - Generates standalone dark/parchment HTML replay with timeline,
     role colors, embedded images, and optional KP-only filtering.
   - Generates clean Markdown log for archival or sharing.
   ============================================================ */
(function (root) {
  "use strict";

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function stripHtml(s) {
    return String(s || "").replace(/<[^>]+>/g, "");
  }

  function speakerColor(name) {
    if (!name || name === "KP") return "#e6c877";
    var palette = ["#9fce95", "#8ec5e8", "#d7a1e8", "#e8a882", "#88d4c4", "#e6b89c", "#b8c7ff"];
    var h = 0;
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return palette[h % palette.length];
  }

  function buildMarkdown(opts) {
    var title = opts.title || "跑团战报";
    var logs = (opts.logs || []).slice().reverse();
    var includePriv = !!opts.includePriv;
    var vtLabel = opts.vtLabel || function () { return ""; };
    var isSpeech = opts.isSpeech || function (e) { return e.kind === "note" && !e.sys; };
    var invs = opts.investigators || [];

    var lines = [];
    lines.push("# " + title + " · 跑团战报");
    lines.push("");
    lines.push("> 导出时间：" + new Date().toLocaleString("zh-CN", { hour12: false }) + " · 共 " + logs.length + " 条记录");
    if (invs.length) {
      lines.push("> 参团调查员：" + invs.map(function (i) {
        return i.name + (i.occupation ? "（" + i.occupation + "）" : "");
      }).join("、"));
    }
    lines.push("");
    lines.push("---");
    lines.push("");

    logs.forEach(function (e) {
      if (e.priv && !includePriv) return;
      var vt = vtLabel(e);
      var prefix = "`[" + (e.t || "") + "]`" + (vt ? " **【" + vt + "】**" : "");
      var privTag = e.priv ? " *[仅KP]*" : "";
      var whisperTag = e.to ? " *[🔒密语]*" : "";
      var body = stripHtml(e.text);
      if (isSpeech(e)) {
        lines.push(prefix + privTag + whisperTag + " **" + (e.byName || "?") + "**：" + body);
      } else {
        var ico = e.kind === "dice" ? "🎲" : e.kind === "san" ? "🧠" : e.kind === "burn" ? "🔥" : e.kind === "op" ? "🛠" : "•";
        lines.push("> " + prefix + privTag + whisperTag + " " + ico + " " + body);
      }
      lines.push("");
    });
    return lines.join("\n");
  }

  function buildHtml(opts) {
    var title = opts.title || "跑团战报";
    var logs = (opts.logs || []).slice().reverse();
    var includePriv = !!opts.includePriv;
    var includeImgs = opts.includeImgs !== false;
    var vtLabel = opts.vtLabel || function () { return ""; };
    var isSpeech = opts.isSpeech || function (e) { return e.kind === "note" && !e.sys; };
    var getImg = opts.getImg || function () { return ""; };
    var invs = opts.investigators || [];

    var filtered = logs.filter(function (e) { return includePriv || !e.priv; });

    var rowsHtml = filtered.map(function (e) {
      var vt = vtLabel(e);
      var privBadge = e.priv ? '<span class="tag priv">仅KP</span>' : "";
      var whisperBadge = e.to ? '<span class="tag whisp">🔒 密语</span>' : "";
      var imgHtml = "";
      if (includeImgs && e.imgs && e.imgs.length) {
        var pics = e.imgs.map(function (m) {
          var src = getImg(m.id);
          return src ? '<img src="' + src + '" alt="' + escHtml(m.name || "图片") + '">' : "";
        }).filter(Boolean).join("");
        if (pics) imgHtml = '<div class="pics">' + pics + "</div>";
      }
      if (isSpeech(e)) {
        var who = e.byName || "?";
        var col = speakerColor(who);
        return '<article class="entry speech' + (who === "KP" ? " kp" : "") + (e.to ? " whisper" : "") + '">' +
          '<div class="meta"><span class="who" style="color:' + col + '">' + escHtml(who) + "</span>" +
          privBadge + whisperBadge +
          (vt ? '<span class="vt">' + escHtml(vt) + "</span>" : "") +
          '<span class="time">' + escHtml(e.t || "") + "</span></div>" +
          '<div class="body">' + e.text + "</div>" + imgHtml + "</article>";
      }
      var ico = e.kind === "dice" ? "🎲" : e.kind === "san" ? "🧠" : e.kind === "burn" ? "🔥" : e.kind === "op" ? "🛠" : "✦";
      return '<div class="entry sys ' + escHtml(e.kind || "note") + '">' +
        '<span class="ico">' + ico + "</span>" + privBadge + whisperBadge +
        (vt ? '<span class="vt">' + escHtml(vt) + "</span>" : "") +
        '<span class="txt">' + e.text + "</span>" +
        '<span class="time">' + escHtml(e.t || "") + "</span>" + imgHtml + "</div>";
    }).join("\n");

    var castHtml = invs.length ? ('<div class="cast">' + invs.map(function (i) {
      return '<span class="pill" style="border-color:' + speakerColor(i.name) + '">' + escHtml(i.name) +
        (i.occupation ? " · " + escHtml(i.occupation) : "") + "</span>";
    }).join("") + "</div>") : "";

    return '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
      "<title>" + escHtml(title) + " · 跑团战报</title>\n<style>\n" +
      ":root{--bg:#0e0b12;--card:#1a1421;--line:#362a42;--ink:#ebe2d5;--muted:#a898b2;--gold:#d9b35b;--sys:#201928}\n" +
      "body.light{--bg:#f5efe4;--card:#fffaf0;--line:#d8ccb8;--ink:#2c241d;--muted:#6f6255;--gold:#8a5d17;--sys:#efe6d6}\n" +
      "*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:'Georgia','Songti SC','Microsoft YaHei',serif;line-height:1.75;padding:28px 16px 64px}\n" +
      "main{max-width:860px;margin:0 auto}header{text-align:center;border-bottom:1px solid var(--line);padding-bottom:20px;margin-bottom:26px}\n" +
      "h1{margin:0 0 8px;color:var(--gold);letter-spacing:3px;font-size:26px}.sub{color:var(--muted);font-size:13px}\n" +
      ".cast{display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-top:14px}\n" +
      ".pill{border:1px solid var(--line);border-radius:999px;padding:3px 12px;font-size:12px;background:var(--card)}\n" +
      ".tools{margin-top:14px}.tools button{border:1px solid var(--gold);background:transparent;color:var(--gold);padding:5px 14px;border-radius:999px;cursor:pointer;font:inherit;font-size:12px}\n" +
      ".entry.speech{background:var(--card);border:1px solid var(--line);border-left:3px solid var(--gold);border-radius:10px;padding:12px 16px;margin-bottom:12px}\n" +
      ".entry.speech.whisper{border-left-color:#a578e0;border-style:dashed}\n" +
      ".meta{display:flex;align-items:center;gap:8px;margin-bottom:4px;font-size:12px}\n" +
      ".who{font-weight:700;font-size:14px}.vt{color:var(--gold);font-family:Consolas,monospace;font-size:11px}\n" +
      ".time{margin-left:auto;color:var(--muted);font-family:Consolas,monospace;font-size:11px}\n" +
      ".body{white-space:pre-wrap;word-break:break-word}.spkn{color:var(--gold);font-weight:700}\n" +
      ".entry.sys{background:var(--sys);border:1px dashed var(--line);border-radius:8px;padding:7px 12px;margin-bottom:9px;font-size:13px;color:var(--muted);display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}\n" +
      ".entry.sys.dice{color:var(--gold)}.entry.sys.san{color:#b48ce0}.entry.sys.burn{color:#e08a5a}\n" +
      ".tag{font-size:11px;padding:1px 7px;border-radius:999px;border:1px solid var(--line)}.tag.priv{color:#e08a7c;border-color:#b5483a}.tag.whisp{color:#c9a6f5;border-color:#7a5aa0}\n" +
      ".pics{display:flex;gap:10px;flex-wrap:wrap;margin-top:10px;width:100%}.pics img{max-width:100%;max-height:420px;border-radius:8px;border:1px solid var(--line)}\n" +
      "</style>\n</head>\n<body>\n<main>\n<header>\n<h1>" + escHtml(title) + "</h1>\n" +
      '<div class="sub">克苏鲁的呼唤 · 跑团战报 · 共 ' + filtered.length + " 条记录 · 导出于 " + escHtml(new Date().toLocaleString("zh-CN", { hour12: false })) + "</div>\n" +
      castHtml +
      '\n<div class="tools"><button onclick="document.body.classList.toggle(\'light\')">切换 暗金 / 羊皮纸 主题</button></div>\n</header>\n' +
      rowsHtml + "\n</main>\n</body>\n</html>";
  }

  var api = { buildMarkdown: buildMarkdown, buildHtml: buildHtml };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.COC_REPLAY = api;
})(typeof window !== "undefined" ? window : globalThis);
