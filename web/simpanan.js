/* Simpanan pada telefon (IndexedDB): salinan data dan barisan rekod belum dihantar. */
window.Simpanan = (function () {
  'use strict';
  var janji = null;

  function buka() {
    if (!janji) {
      janji = new Promise(function (ok, gagal) {
        var req = indexedDB.open('ermt', 1);
        req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
        req.onsuccess = function () { ok(req.result); };
        req.onerror = function () { janji = null; gagal(req.error); };
      });
    }
    return janji;
  }

  function jalan(mod, fn) {
    return buka().then(function (db) {
      return new Promise(function (ok, gagal) {
        var tx = db.transaction('kv', mod);
        var req = fn(tx.objectStore('kv'));
        tx.oncomplete = function () { ok(req.result); };
        tx.onerror = tx.onabort = function () { gagal(tx.error); };
      });
    });
  }

  function julat(awalan) { return IDBKeyRange.bound(awalan, awalan + '\uffff'); }

  return {
    ambil: function (k) { return jalan('readonly', function (s) { return s.get(k); }); },
    simpan: function (k, v) { return jalan('readwrite', function (s) { return s.put(v, k); }); },
    padam: function (k) { return jalan('readwrite', function (s) { return s.delete(k); }); },
    senarai: function (awalan) { return jalan('readonly', function (s) { return s.getAll(julat(awalan)); }); },
    kunci: function (awalan) { return jalan('readonly', function (s) { return s.getAllKeys(julat(awalan)); }); },
    kosongkan: function () { return jalan('readwrite', function (s) { return s.clear(); }); }
  };
})();
