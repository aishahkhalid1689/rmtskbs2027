/**
 * e-RMT SK Batu Sembilan - API (Fasa 0 dan 1)
 * Rujuk docs/05-BSD.md. Tiada PIN atau rahsia ditulis dalam kod ini.
 */

var ZON = 'Asia/Kuala_Lumpur';
var HAD_CUBAAN = 10;
var TEMPOH_KUNCI_SAAT = 15 * 60;
var LUPUT_SAAT = { guru: 365 * 24 * 60 * 60, admin: 2 * 60 * 60 };

var TAB = {
  Murid: ['id', 'nama', 'kelas', 'aktif', 'dikemaskini'],
  Rehat: ['id', 'nama', 'masa', 'susunan', 'aktif'],
  Kelas: ['kelas', 'rehat_id'],
  Guru: ['id', 'nama', 'aktif'],
  Sesi: ['id', 'tarikh', 'rehat_id', 'guru_id', 'dihantar_pada',
    'dikemaskini_oleh', 'dikemaskini_pada', 'versi', 'request_id'],
  Kehadiran: ['sesi_id', 'tarikh', 'murid_id', 'nama', 'kelas', 'status']
};

// Lajur yang mesti kekal sebagai teks supaya Sheet tidak menukarnya
var LAJUR_TEKS = {
  Rehat: ['masa'],
  Sesi: ['id', 'tarikh'],
  Kehadiran: ['sesi_id', 'tarikh']
};

/* ---------- Fasa 0: setup ---------- */

/** Jalankan daripada editor. Selamat dijalankan semula. */
function setupSystem() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  Object.keys(TAB).forEach(function (nama) {
    var sheet = ss.getSheetByName(nama) || ss.insertSheet(nama);
    var header = TAB[nama];
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
    }
    sheet.setFrozenRows(1);
    (LAJUR_TEKS[nama] || []).forEach(function (lajur) {
      sheet.getRange(1, header.indexOf(lajur) + 1, sheet.getMaxRows(), 1).setNumberFormat('@');
    });
  });

  var rehat = ss.getSheetByName('Rehat');
  if (rehat.getLastRow() < 2) {
    rehat.getRange(2, 1, 2, TAB.Rehat.length).setValues([
      ['R1', 'Rehat 1', '', 1, true],
      ['R2', 'Rehat 2', '', 2, true]
    ]);
  }

  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('TOKEN_SECRET')) {
    props.setProperty('TOKEN_SECRET', rawak_() + rawak_());
  }
  if (!props.getProperty('HASH_GURU') || !props.getProperty('HASH_ADMIN')) {
    janaPin_(props);
  } else {
    Logger.log('PIN sedia ada dikekalkan. (Jika terlupa, jalankan resetPin.)');
  }
  Logger.log('Setup selesai.');
}

/** Jika PIN hilang: jalankan daripada editor. Semua telefon perlu masuk semula. */
function resetPin() {
  janaPin_(PropertiesService.getScriptProperties());
}

function janaPin_(props) {
  var pinGuru = pinRawak_();
  var pinAdmin = pinRawak_();
  while (pinAdmin === pinGuru) pinAdmin = pinRawak_();

  var salt = rawak_();
  props.setProperties({
    SALT: salt,
    HASH_GURU: hashPin_(salt, pinGuru),
    HASH_ADMIN: hashPin_(salt, pinAdmin),
    VERSI_PIN: String(Number(props.getProperty('VERSI_PIN') || 0) + 1)
  });
  Logger.log('PIN GURU  : ' + pinGuru);
  Logger.log('PIN ADMIN : ' + pinAdmin);
  Logger.log('Catat sekarang. PIN ini tidak dipaparkan lagi.');
}

function rawak_() {
  return Utilities.getUuid().replace(/-/g, '');
}

function pinRawak_() {
  var n = parseInt(rawak_().slice(0, 7), 16) % 1000000;
  return ('000000' + n).slice(-6);
}

function hashPin_(salt, pin) {
  var bait = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, salt + ':' + pin, Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(bait);
}

/* ---------- Fasa 1: API ---------- */

function doGet() {
  return json_({ ok: true, message: 'e-RMT API aktif' });
}

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    if (req.action === 'login') return json_(login_(req));

    var sesi = semakToken_(req.token);
    if (!sesi) return json_(ralat_('TOKEN', 'Sila masukkan PIN semula.'));

    if (req.action === 'bootstrap') return json_(bootstrap_(sesi));
    return json_(ralat_('ACTION', 'Tindakan tidak dikenali.'));
  } catch (err) {
    console.error(err);
    return json_(ralat_('SERVER', 'Ralat pada server. Cuba lagi.'));
  }
}

function login_(req) {
  var role = req.role === 'admin' ? 'admin' : 'guru';
  var pin = String(req.pin || '');

  // Dikunci supaya cubaan serentak tidak terlepas daripada kiraan
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var cache = CacheService.getScriptCache();
    var kunci = 'kunci_' + role;
    var kiraan = 'salah_' + role;
    var mesejKunci = 'Terlalu banyak cubaan. Cuba semula selepas 15 minit.';
    if (cache.get(kunci)) return ralat_('KUNCI', mesejKunci);

    var props = PropertiesService.getScriptProperties();
    var hash = props.getProperty(role === 'admin' ? 'HASH_ADMIN' : 'HASH_GURU');
    if (!hash) return ralat_('SETUP', 'Sistem belum disediakan. Jalankan setupSystem.');

    if (!/^\d{6}$/.test(pin) || hashPin_(props.getProperty('SALT'), pin) !== hash) {
      var n = Number(cache.get(kiraan) || 0) + 1;
      if (n >= HAD_CUBAAN) {
        cache.put(kunci, '1', TEMPOH_KUNCI_SAAT);
        cache.remove(kiraan);
        return ralat_('KUNCI', mesejKunci);
      }
      cache.put(kiraan, String(n), TEMPOH_KUNCI_SAAT);
      return ralat_('PIN', 'PIN tidak betul');
    }

    cache.remove(kiraan);
    var exp = kini_() + LUPUT_SAAT[role];
    return { ok: true, role: role, exp: exp, token: buatToken_(role, exp) };
  } finally {
    lock.releaseLock();
  }
}

function buatToken_(role, exp) {
  var props = PropertiesService.getScriptProperties();
  var isi = Utilities.base64EncodeWebSafe(JSON.stringify({
    r: role, v: Number(props.getProperty('VERSI_PIN')), exp: exp
  }));
  return isi + '.' + tandatangan_(isi);
}

function tandatangan_(isi) {
  var rahsia = PropertiesService.getScriptProperties().getProperty('TOKEN_SECRET');
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(isi, rahsia));
}

/** Pulangkan {role} jika token sah, jika tidak null. */
function semakToken_(token) {
  var bahagian = String(token || '').split('.');
  if (bahagian.length !== 2 || tandatangan_(bahagian[0]) !== bahagian[1]) return null;

  var data = JSON.parse(Utilities.newBlob(
    Utilities.base64DecodeWebSafe(bahagian[0])).getDataAsString());
  var versi = Number(PropertiesService.getScriptProperties().getProperty('VERSI_PIN'));
  if (data.v !== versi || data.exp <= kini_()) return null;
  return { role: data.r };
}

function bootstrap_(sesi) {
  var aktif = function (r) { return r.aktif === true || String(r.aktif).toUpperCase() === 'TRUE'; };
  var pilih = function (senarai, medan) {
    return senarai.map(function (r) {
      var o = {};
      medan.forEach(function (m) { o[m] = String(r[m]); });
      return o;
    });
  };

  var rehat = baca_('Rehat').filter(aktif).sort(function (a, b) { return a.susunan - b.susunan; });
  return {
    ok: true,
    role: sesi.role,
    masa: Utilities.formatDate(new Date(), ZON, "yyyy-MM-dd'T'HH:mm:ss"),
    guru: pilih(baca_('Guru').filter(aktif), ['id', 'nama']),
    rehat: pilih(rehat, ['id', 'nama', 'masa']),
    kelas: pilih(baca_('Kelas'), ['kelas', 'rehat_id']),
    murid: pilih(baca_('Murid').filter(aktif), ['id', 'nama', 'kelas'])
  };
}

/** Baca satu tab sebagai senarai objek mengikut header. */
function baca_(nama) {
  var nilai = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nama)
    .getDataRange().getValues();
  var header = nilai.shift();
  return nilai
    .filter(function (baris) { return baris[0] !== ''; })
    .map(function (baris) {
      var o = {};
      header.forEach(function (h, i) { o[h] = baris[i]; });
      return o;
    });
}

function kini_() {
  return Math.floor(Date.now() / 1000);
}

function ralat_(code, message) {
  return { ok: false, code: code, message: message };
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
