// Tiruan ringkas servis Apps Script supaya Code.gs boleh diuji dengan Node
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

function createBackend() {
  const sheets = {};
  const props = {};
  const cache = {};
  const logs = [];
  let offset = 0;
  const now = () => Date.now() + offset;

  function makeSheet() {
    const rows = [];
    let max = 1000;
    const sheet = {
      rows,
      getLastRow: () => rows.length,
      getMaxRows: () => max,
      insertRowsAfter: (after, n) => { max += n; },
      setFrozenRows: () => {},
      getDataRange: () => ({ getValues: () => rows.map((r) => r.slice()) }),
      getRange: (r, c, n = 1) => {
        // Apps Script menolak julat di luar grid
        if (r + n - 1 > max) throw new Error('Julat di luar baris sheet');
        const range = {
          setValues(v) {
            v.forEach((line, i) => {
              rows[r - 1 + i] = rows[r - 1 + i] || [];
              line.forEach((x, j) => { rows[r - 1 + i][c - 1 + j] = x; });
            });
            return range;
          },
          setFontWeight: () => range,
          setNumberFormat: () => range
        };
        return range;
      }
    };
    return sheet;
  }

  const b64 = (x) => Buffer.from(x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  const ctx = {
    console: { error: () => {} },
    Date: class extends Date {
      constructor(...a) { if (a.length) super(...a); else super(now()); }
      static now() { return now(); }
    },
    Logger: { log: (m) => logs.push(String(m)) },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({
      getSheetByName: (n) => sheets[n] || null,
      insertSheet: (n) => (sheets[n] = makeSheet())
    }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (k in props ? props[k] : null),
      setProperty: (k, v) => { props[k] = v; },
      setProperties: (o) => Object.assign(props, o)
    }) },
    CacheService: { getScriptCache: () => ({
      get: (k) => (cache[k] && cache[k].exp > now() ? cache[k].v : null),
      put: (k, v, s) => { cache[k] = { v, exp: now() + s * 1000 }; },
      remove: (k) => { delete cache[k]; }
    }) },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      getUuid: () => crypto.randomUUID(),
      computeDigest: (a, s) => [...crypto.createHash(a).update(s).digest()],
      computeHmacSha256Signature: (v, k) => [...crypto.createHmac('sha256', k).update(v).digest()],
      base64EncodeWebSafe: b64,
      base64DecodeWebSafe: (s) => [...Buffer.from(s, 'base64url')],
      newBlob: (bytes) => ({ getDataAsString: () => Buffer.from(bytes).toString() }),
      formatDate: (d, zon, corak) => {
        const t = new Date(d.getTime() + 8 * 3600000).toISOString(); // Asia/Kuala_Lumpur
        if (corak === 'yyyy-MM-dd') return t.slice(0, 10);
        if (corak === 'HH:mm') return t.slice(11, 16);
        return t.slice(0, 19);
      }
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (text) => ({ text, setMimeType() { return this; } })
    }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8'), ctx);

  return {
    ctx, sheets, props, logs,
    advance: (seconds) => { offset += seconds * 1000; },
    call: (body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text),
    pins: () => {
      const find = (label) => logs.filter((l) => l.startsWith(label)).pop().split(': ')[1];
      return { guru: find('PIN GURU'), admin: find('PIN ADMIN') };
    }
  };
}

module.exports = { createBackend };
