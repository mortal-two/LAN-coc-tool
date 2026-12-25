/* ============================================================
   Unified Media Store:
   - On Electron desktop: persists image data URLs to disk via
     scoped IPC (userData/media/<role>/<bucket>/<id>.dat),
     removing the 5 MB localStorage quota limit.
   - On mobile / tablet / PC browser: persists images to IndexedDB
     (coc_media_idb_v1, 30 MB budget) so maps & notepad images never
     exhaust the 5 MB localStorage quota, with safe fallback when
     IndexedDB or localStorage is blocked (e.g. Private Mode).
   - Maintains an in-memory cache so existing synchronous imgGet()
     calls work seamlessly while disk/IDB I/O runs in the background.
   ============================================================ */
(function (root) {
  "use strict";

  var cache = {};      // key = bucket + "#" + id -> dataUrl
  var loadedBuckets = {};
  var IDB_NAME = "coc_media_idb_v1";
  var IDB_STORE = "media";
  var idbPromise = null;
  var idbBroken = false;

  function hasDesktopMedia() {
    return !!(root.cocDesktop && typeof root.cocDesktop.mediaSave === "function");
  }

  function hasIdb() {
    return !hasDesktopMedia() && !idbBroken && typeof root.indexedDB !== "undefined";
  }

  function openIdb() {
    if (!hasIdb()) return Promise.resolve(null);
    if (idbPromise) return idbPromise;
    idbPromise = new Promise(function (resolve) {
      try {
        var req = root.indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE, { keyPath: "k" });
          }
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { idbBroken = true; resolve(null); };
      } catch (e) {
        idbBroken = true;
        resolve(null);
      }
    });
    return idbPromise;
  }

  function idbKey(role, bucket, id) {
    return String(role || "pl") + "|" + safeBucket(bucket) + "|" + String(id || "");
  }

  function idbPut(role, bucket, id, dataUrl) {
    return openIdb().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(IDB_STORE, "readwrite");
          tx.objectStore(IDB_STORE).put({ k: idbKey(role, bucket, id), r: String(role || "pl"), b: safeBucket(bucket), id: String(id), d: dataUrl });
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    });
  }

  function idbDelete(role, bucket, id) {
    return openIdb().then(function (db) {
      if (!db) return;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(IDB_STORE, "readwrite");
          tx.objectStore(IDB_STORE).delete(idbKey(role, bucket, id));
          tx.oncomplete = tx.onerror = function () { resolve(); };
        } catch (e) { resolve(); }
      });
    });
  }

  function idbPurgeBucket(role, bucket) {
    var prefix = String(role || "pl") + "|" + safeBucket(bucket) + "|";
    return openIdb().then(function (db) {
      if (!db) return;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(IDB_STORE, "readwrite");
          var st = tx.objectStore(IDB_STORE);
          var req = st.openCursor();
          req.onsuccess = function () {
            var cur = req.result;
            if (!cur) return;
            if (String(cur.key || "").indexOf(prefix) === 0) cur.delete();
            cur.continue();
          };
          tx.oncomplete = tx.onerror = function () { resolve(); };
        } catch (e) { resolve(); }
      });
    });
  }

  function idbLoadBucket(role, bucket) {
    var prefix = String(role || "pl") + "|" + safeBucket(bucket) + "|";
    return openIdb().then(function (db) {
      if (!db) return {};
      return new Promise(function (resolve) {
        var map = {};
        try {
          var tx = db.transaction(IDB_STORE, "readonly");
          var req = tx.objectStore(IDB_STORE).openCursor();
          req.onsuccess = function () {
            var cur = req.result;
            if (!cur) return;
            var val = cur.value;
            if (val && String(val.k || "").indexOf(prefix) === 0 && val.id && val.d) {
              map[val.id] = val.d;
            }
            cur.continue();
          };
          tx.oncomplete = function () { resolve(map); };
          tx.onerror = function () { resolve(map); };
        } catch (e) { resolve(map); }
      });
    });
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
          } else if (hasIdb()) {
            idbPut(role, bucket, id, v).then(function (ok) {
              if (ok) { try { root.localStorage.removeItem(legacyLsKey); } catch (e) {} }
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
    if (hasIdb()) {
      idbPut(role, b, id, dataUrl).then(function (ok) {
        if (!ok && legacyLsKey) {
          try { root.localStorage.setItem(legacyLsKey, dataUrl); } catch (e) {}
        }
      }).catch(function () {});
      return true;
    }
    if (legacyLsKey) {
      try { root.localStorage.setItem(legacyLsKey, dataUrl); return true; }
      catch (e) { return true; } // keep in memory for current session even in restricted Private Mode
    }
    return true;
  }

  function drop(role, bucket, id, legacyLsKey) {
    if (!id) return;
    var b = safeBucket(bucket);
    delete cache[ck(b, id)];
    if (hasDesktopMedia()) {
      root.cocDesktop.mediaDelete(role, b, id).catch(function () {});
    } else if (hasIdb()) {
      idbDelete(role, b, id).catch(function () {});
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
    } else if (hasIdb()) {
      idbPurgeBucket(role, b).catch(function () {});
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
    if (loadedBuckets[b]) {
      if (typeof onDone === "function") onDone();
      return Promise.resolve();
    }
    loadedBuckets[b] = true;
    var loader = hasDesktopMedia()
      ? root.cocDesktop.mediaLoadBucket(role, b)
      : (hasIdb() ? idbLoadBucket(role, b) : Promise.resolve({}));
    return loader.then(function (map) {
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
    hasIdb: hasIdb,
    budgetBytes: function () { return hasDesktopMedia() ? 200 * 1024 * 1024 : (hasIdb() ? 30 * 1024 * 1024 : 4200000); },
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
