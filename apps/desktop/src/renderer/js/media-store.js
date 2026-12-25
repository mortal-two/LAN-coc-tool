/* ============================================================
   Unified Media Store:
   - On Electron desktop: persists image data URLs to disk via
     scoped IPC (userData/media/<role>/<bucket>/<id>.dat),
     removing the 5 MB localStorage quota limit.
   - Maintains an in-memory cache so existing synchronous imgGet()
     calls work seamlessly while disk I/O runs in the background.
   - Transparently reads legacy localStorage entries if present.
   ============================================================ */
(function (root) {
  "use strict";

  var cache = {};      // key = bucket + "#" + id -> dataUrl
  var loadedBuckets = {};

  function hasDesktopMedia() {
    return !!(root.cocDesktop && typeof root.cocDesktop.mediaSave === "function");
  }

  function safeBucket(slug) {
    var s = String(slug || "_default").trim().replace(/[^a-zA-Z0-9._\-\u4e00-\u9fa5]+/g, "_");
    return s.slice(0, 64) || "_default";
  }

  function ck(bucket, id) { return safeBucket(bucket) + "#" + id; }

  function get(role, bucket, id, legacyLsKey) {
    if (!id) return "";
    var k = ck(bucket, id);
    if (cache[k]) return cache[k];
    if (legacyLsKey) {
      try {
        var v = root.localStorage.getItem(legacyLsKey) || "";
        if (v) {
          cache[k] = v;
          if (hasDesktopMedia()) {
            root.cocDesktop.mediaSave(role, safeBucket(bucket), id, v).then(function () {
              try { root.localStorage.removeItem(legacyLsKey); } catch (e) {}
            }).catch(function () {});
          }
          return v;
        }
      } catch (e) {}
    }
    return "";
  }

  function put(role, bucket, id, dataUrl, legacyLsKey) {
    if (!id || !dataUrl) return false;
    var b = safeBucket(bucket);
    cache[ck(b, id)] = dataUrl;
    if (hasDesktopMedia()) {
      root.cocDesktop.mediaSave(role, b, id, dataUrl).catch(function () {});
      return true;
    }
    if (legacyLsKey) {
      try { root.localStorage.setItem(legacyLsKey, dataUrl); return true; }
      catch (e) { return false; }
    }
    return true;
  }

  function drop(role, bucket, id, legacyLsKey) {
    if (!id) return;
    var b = safeBucket(bucket);
    delete cache[ck(b, id)];
    if (hasDesktopMedia()) {
      root.cocDesktop.mediaDelete(role, b, id).catch(function () {});
    }
    if (legacyLsKey) {
      try { root.localStorage.removeItem(legacyLsKey); } catch (e) {}
    }
  }

  function purge(role, bucket, legacyPrefix) {
    var b = safeBucket(bucket);
    var pre = b + "#";
    Object.keys(cache).forEach(function (k) {
      if (k.indexOf(pre) === 0) delete cache[k];
    });
    delete loadedBuckets[b];
    if (hasDesktopMedia()) {
      root.cocDesktop.mediaPurge(role, b).catch(function () {});
    }
    if (legacyPrefix) {
      try {
        var kill = [];
        for (var i = 0; i < root.localStorage.length; i++) {
          var lk = root.localStorage.key(i);
          if (lk && lk.indexOf(legacyPrefix) === 0) kill.push(lk);
        }
        kill.forEach(function (lk) { try { root.localStorage.removeItem(lk); } catch (e) {} });
      } catch (e) {}
    }
  }

  function hydrateBucket(role, bucket, onDone) {
    var b = safeBucket(bucket);
    if (!hasDesktopMedia()) {
      if (typeof onDone === "function") onDone();
      return Promise.resolve();
    }
    if (loadedBuckets[b]) {
      if (typeof onDone === "function") onDone();
      return Promise.resolve();
    }
    loadedBuckets[b] = true;
    return root.cocDesktop.mediaLoadBucket(role, b).then(function (map) {
      if (map && typeof map === "object") {
        Object.keys(map).forEach(function (id) {
          if (map[id]) cache[ck(b, id)] = map[id];
        });
      }
      if (typeof onDone === "function") onDone();
    }).catch(function () {
      if (typeof onDone === "function") onDone();
    });
  }

  function usedBytes(bucket, legacyPrefix) {
    var b = safeBucket(bucket), pre = b + "#", n = 0;
    Object.keys(cache).forEach(function (k) {
      if (k.indexOf(pre) === 0) n += (cache[k] || "").length;
    });
    if (!hasDesktopMedia() && legacyPrefix) {
      try {
        for (var i = 0; i < root.localStorage.length; i++) {
          var lk = root.localStorage.key(i);
          if (lk && lk.indexOf(legacyPrefix) === 0) n += (root.localStorage.getItem(lk) || "").length + lk.length;
        }
      } catch (e) {}
    }
    return n;
  }

  var api = {
    isDesktop: hasDesktopMedia,
    budgetBytes: function () { return hasDesktopMedia() ? 200 * 1024 * 1024 : 4200000; },
    get: get,
    put: put,
    drop: drop,
    purge: purge,
    hydrateBucket: hydrateBucket,
    usedBytes: usedBytes
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.COC_MEDIA = api;
})(typeof window !== "undefined" ? window : globalThis);
