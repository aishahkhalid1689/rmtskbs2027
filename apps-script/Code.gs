/**
 * e-RMT SK Batu Sembilan - API (Fasa 0 hingga 2)
 * Rujuk docs/05-BSD.md. Tiada PIN atau rahsia ditulis dalam kod ini.
 */

var ZON = 'Asia/Kuala_Lumpur';
var PIN_SAH = /^[A-Za-z0-9]{6,32}$/; // huruf besar dan kecil dibezakan
var HAD_CUBAAN = 10;
var TEMPOH_KUNCI_SAAT = 15 * 60;
var LUPUT_SAAT = { guru: 365 * 24 * 60 * 60, admin: 2 * 60 * 60 };

var TAB = {
  Murid: ['id', 'nama', 'kelas', 'aktif', 'dikemaskini', 'rmt'],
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
    sheet.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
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
    if (TINDAKAN_MURID.hasOwnProperty(req.action)) {
      return json_(denganKunci_(function () { return TINDAKAN_MURID[req.action](req, sesi); }));
    }
    if (TINDAKAN_ADMIN.hasOwnProperty(req.action)) {
      if (sesi.role !== 'admin') return json_(ralat_('DILARANG', 'Untuk admin sahaja.'));
      return json_(denganKunci_(function () { return TINDAKAN_ADMIN[req.action](req, sesi); }));
    }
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

    if (!PIN_SAH.test(pin) || hashPin_(props.getProperty('SALT'), pin) !== hash) {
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
  var aktif = aktif_;
  var pilih = function (senarai, medan) {
    return senarai.map(function (r) {
      var o = {};
      medan.forEach(function (m) { o[m] = String(r[m]); });
      return o;
    });
  };

  var semuaRehat = baca_('Rehat').sort(function (a, b) { return a.susunan - b.susunan; });
  var semuaGuru = baca_('Guru');
  var hasil = {
    ok: true,
    role: sesi.role,
    masa: Utilities.formatDate(new Date(), ZON, "yyyy-MM-dd'T'HH:mm:ss"),
    guru: pilih(semuaGuru.filter(aktif), ['id', 'nama']),
    rehat: pilih(semuaRehat.filter(aktif), ['id', 'nama', 'masa']),
    kelas: pilih(baca_('Kelas'), ['kelas', 'rehat_id']),
    murid: baca_('Murid').filter(aktif).map(function (m) {
      return { id: String(m.id), nama: String(m.nama), kelas: String(m.kelas), rmt: benar_(m.rmt) };
    })
  };
  if (sesi.role === 'admin') {
    var denganStatus = function (senarai, medan) {
      return pilih(senarai, medan).map(function (o, i) { o.aktif = aktif(senarai[i]); return o; });
    };
    hasil.semuaGuru = denganStatus(semuaGuru, ['id', 'nama']);
    hasil.semuaRehat = denganStatus(semuaRehat, ['id', 'nama', 'masa']);
  }
  return hasil;
}

/* ---------- Fasa 2: tindakan admin ---------- */

// Guru dan admin
var TINDAKAN_MURID = {
  setRmt: setRmt_,
  tambahMurid: tambahMurid_,
  buangMurid: buangMurid_
};

var HAD_BARIS = 2000;

var TINDAKAN_ADMIN = {
  uploadMurid: uploadMurid_,
  saveRehat: saveRehat_,
  saveKelas: saveKelas_,
  saveGuru: saveGuru_,
  changePin: changePin_
};

function denganKunci_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

/**
 * Bandingkan fail dengan senarai sedia ada. req.pratonton = true: kira sahaja.
 * Tiada rekod dipadam; yang tiada dalam fail dinyahaktifkan.
 */
function uploadMurid_(req, sesi) {
  var rows = req.rows;
  if (!Array.isArray(rows) || !rows.length) return ralat_('INPUT', 'Fail tiada murid.');
  if (rows.length > HAD_BARIS) return ralat_('INPUT', 'Maksimum ' + HAD_BARIS + ' baris.');

  var dalamFail = {};
  var senarai = [];
  for (var i = 0; i < rows.length; i++) {
    var nama = bersih_(rows[i] && rows[i].nama);
    var kelas = bersih_(rows[i] && rows[i].kelas);
    if (!nama || !kelas) return ralat_('INPUT', 'Nama dan kelas wajib diisi.');
    var k = nama + '|' + kelas;
    if (dalamFail[k]) return ralat_('INPUT', 'Nama berganda: ' + nama + ' (' + kelas + ')');
    dalamFail[k] = true;
    senarai.push({ nama: nama, kelas: kelas, kunci: k });
  }

  var murid = baca_('Murid');
  var sedia = {};
  murid.forEach(function (m) { sedia[bersih_(m.nama) + '|' + bersih_(m.kelas)] = m; });

  var kini = new Date();
  var baharu = [];
  var dikekalkan = 0;
  var dinyahaktifkan = [];

  senarai.forEach(function (r) {
    var m = sedia[r.kunci];
    if (!m) {
      murid.push({ id: Utilities.getUuid(), nama: r.nama, kelas: r.kelas, aktif: true, dikemaskini: kini, rmt: false });
      baharu.push({ nama: r.nama, kelas: r.kelas });
      return;
    }
    dikekalkan++;
    if (!aktif_(m)) { m.aktif = true; m.dikemaskini = kini; }
  });
  murid.forEach(function (m) {
    var k = bersih_(m.nama) + '|' + bersih_(m.kelas);
    if (!dalamFail[k] && aktif_(m)) {
      dinyahaktifkan.push({ nama: String(m.nama), kelas: String(m.kelas) });
      m.aktif = false;
      m.rmt = false;
      m.dikemaskini = kini;
    }
  });

  var ringkasan = { baharu: baharu.length, dikekalkan: dikekalkan, dinyahaktifkan: dinyahaktifkan };
  if (req.pratonton) return { ok: true, ringkasan: ringkasan };

  var kelasList = baca_('Kelas');
  var adaKelas = {};
  kelasList.forEach(function (x) { adaKelas[bersih_(x.kelas)] = true; });
  senarai.forEach(function (r) {
    if (!adaKelas[r.kelas]) {
      adaKelas[r.kelas] = true;
      kelasList.push({ kelas: r.kelas, rehat_id: '' });
    }
  });

  tulis_('Kelas', kelasList);
  tulis_('Murid', murid);
  var hasil = bootstrap_(sesi);
  hasil.ringkasan = ringkasan;
  return hasil;
}

/** Masukkan (rmt: true) atau keluarkan murid daripada RMT. */
function setRmt_(req, sesi) {
  var murid = baca_('Murid');
  var ikutId = {};
  murid.forEach(function (m) { if (aktif_(m)) ikutId[String(m.id)] = m; });
  var tambah = Array.isArray(req.tambah) ? req.tambah : [];
  var buang = Array.isArray(req.buang) ? req.buang : [];
  var semua = tambah.concat(buang);
  for (var i = 0; i < semua.length; i++) {
    if (!ikutId.hasOwnProperty(String(semua[i]))) {
      return ralat_('INPUT', 'Murid tidak wujud. Muat semula halaman.');
    }
  }
  var kini = new Date();
  var tanda = function (rmt) {
    return function (id) { ikutId[String(id)].rmt = rmt; ikutId[String(id)].dikemaskini = kini; };
  };
  tambah.forEach(tanda(true));
  buang.forEach(tanda(false));
  tulis_('Murid', murid);
  return bootstrap_(sesi);
}

function tambahMurid_(req, sesi) {
  var nama = bersih_(req.nama);
  var kelas = bersih_(req.kelas);
  if (!nama || !kelas) return ralat_('INPUT', 'Nama dan kelas wajib diisi.');

  var murid = baca_('Murid');
  var rekod = null;
  murid.forEach(function (m) { if (bersih_(m.nama) === nama && bersih_(m.kelas) === kelas) rekod = m; });
  if (rekod && aktif_(rekod)) return ralat_('INPUT', 'Murid ini sudah ada dalam senarai.');
  if (!rekod) {
    rekod = { id: Utilities.getUuid(), nama: nama, kelas: kelas };
    murid.push(rekod);
  }
  rekod.aktif = true;
  rekod.rmt = req.rmt === true;
  rekod.dikemaskini = new Date();

  var kelasList = baca_('Kelas');
  if (!kelasList.some(function (k) { return bersih_(k.kelas) === kelas; })) {
    kelasList.push({ kelas: kelas, rehat_id: '' });
    tulis_('Kelas', kelasList);
  }
  tulis_('Murid', murid);
  return bootstrap_(sesi);
}

/** Murid dinyahaktifkan, tidak dipadam, supaya rekod lama kekal. */
function buangMurid_(req, sesi) {
  var murid = baca_('Murid');
  var rekod = null;
  murid.forEach(function (m) { if (String(m.id) === String(req.id)) rekod = m; });
  if (!rekod) return ralat_('INPUT', 'Murid tidak wujud.');
  rekod.aktif = false;
  rekod.rmt = false;
  rekod.dikemaskini = new Date();
  tulis_('Murid', murid);
  return bootstrap_(sesi);
}

function saveRehat_(req, sesi) {
  var input = req.rehat || {};
  var nama = bersihLabel_(input.nama);
  var masa = String(input.masa || '').trim();
  if (!nama) return ralat_('INPUT', 'Nama waktu rehat wajib diisi.');
  if (masa && !/^([01]\d|2[0-3]):[0-5]\d$/.test(masa)) return ralat_('INPUT', 'Masa tidak sah.');

  var rehat = baca_('Rehat');
  var rekod = simpanRekod_(rehat, input, nama, 'R', 'Waktu rehat');
  if (rekod.ok === false) return rekod;
  rekod.masa = masa;
  if (!rekod.susunan) {
    rekod.susunan = rehat.reduce(function (n, r) { return Math.max(n, Number(r.susunan) || 0); }, 0) + 1;
  }
  tulis_('Rehat', rehat);

  // Kelas bagi waktu rehat yang dinyahaktifkan kembali "belum ditetapkan"
  if (!rekod.aktif) {
    var kelas = baca_('Kelas');
    kelas.forEach(function (k) { if (String(k.rehat_id) === String(rekod.id)) k.rehat_id = ''; });
    tulis_('Kelas', kelas);
  }
  return bootstrap_(sesi);
}

function saveGuru_(req, sesi) {
  var input = req.guru || {};
  var nama = bersihLabel_(input.nama);
  if (!nama) return ralat_('INPUT', 'Nama guru wajib diisi.');

  var guru = baca_('Guru');
  var rekod = simpanRekod_(guru, input, nama, 'G', 'Nama guru');
  if (rekod.ok === false) return rekod;
  tulis_('Guru', guru);
  return bootstrap_(sesi);
}

/** Tambah atau kemas kini satu rekod {id, nama, aktif}. */
function simpanRekod_(senarai, input, nama, awalan, label) {
  var id = String(input.id || '');
  var rekod = null;
  for (var i = 0; i < senarai.length; i++) {
    if (id && String(senarai[i].id) === id) rekod = senarai[i];
    else if (String(senarai[i].nama).toLowerCase() === nama.toLowerCase()) {
      return ralat_('INPUT', label + ' sudah wujud.');
    }
  }
  if (id && !rekod) return ralat_('INPUT', 'Rekod tidak wujud.');
  if (!rekod) {
    rekod = { id: awalan + Utilities.getUuid().slice(0, 8) };
    senarai.push(rekod);
  }
  rekod.nama = nama;
  rekod.aktif = input.aktif !== false;
  return rekod;
}

function saveKelas_(req, sesi) {
  var kelas = baca_('Kelas');
  var ikutNama = {};
  kelas.forEach(function (k) { ikutNama[String(k.kelas)] = k; });
  var rehatAktif = {};
  baca_('Rehat').filter(aktif_).forEach(function (r) { rehatAktif[String(r.id)] = true; });

  var senarai = Array.isArray(req.senarai) ? req.senarai : [];
  for (var i = 0; i < senarai.length; i++) {
    var rekod = ikutNama[String(senarai[i].kelas)];
    var rehatId = String(senarai[i].rehat_id || '');
    if (!rekod || (rehatId && !rehatAktif[rehatId])) {
      return ralat_('INPUT', 'Kelas atau waktu rehat tidak wujud.');
    }
    rekod.rehat_id = rehatId;
  }
  tulis_('Kelas', kelas);
  return bootstrap_(sesi);
}

function changePin_(req) {
  var role = req.role === 'admin' ? 'admin' : 'guru';
  var pin = String(req.pin || '');
  if (!PIN_SAH.test(pin)) return ralat_('INPUT', 'PIN mesti 6 hingga 32 huruf atau angka.');

  var props = PropertiesService.getScriptProperties();
  var hash = hashPin_(props.getProperty('SALT'), pin);
  if (hash === props.getProperty(role === 'admin' ? 'HASH_GURU' : 'HASH_ADMIN')) {
    return ralat_('INPUT', 'PIN guru dan admin mesti berbeza.');
  }
  var baharu = { VERSI_PIN: String(Number(props.getProperty('VERSI_PIN')) + 1) };
  baharu[role === 'admin' ? 'HASH_ADMIN' : 'HASH_GURU'] = hash;
  props.setProperties(baharu);
  return { ok: true };
}

function aktif_(r) {
  return benar_(r.aktif);
}

function benar_(v) {
  return v === true || String(v).toUpperCase() === 'TRUE';
}

// Buang ruang berlebihan dan aksara formula di awal teks (TRD 6)
function bersihLabel_(teks) {
  return String(teks == null ? '' : teks).replace(/\s+/g, ' ')
    .replace(/^[\s=+\-@]+/, '').trim().slice(0, 100);
}

// Nama murid dan kelas disimpan dalam huruf besar (BSD 3)
function bersih_(teks) {
  return bersihLabel_(teks).toUpperCase();
}

/** Tulis semula semua baris data dalam satu operasi. Senarai tidak pernah mengecil. */
function tulis_(nama, senarai) {
  if (!senarai.length) return;
  var header = TAB[nama];
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nama);
  var nilai = senarai.map(function (o) {
    return header.map(function (h) { return o[h] == null ? '' : o[h]; });
  });
  // Baris kosong di tengah ditapis semasa baca, jadi kosongkan baki di bawah
  while (nilai.length < sheet.getLastRow() - 1) {
    nilai.push(header.map(function () { return ''; }));
  }
  // Teks kekal teks: "1/2" tidak boleh jadi tarikh
  header.forEach(function (h, i) {
    if (['id', 'nama', 'kelas', 'rehat_id', 'masa'].indexOf(h) >= 0) {
      sheet.getRange(2, i + 1, nilai.length, 1).setNumberFormat('@');
    }
  });
  sheet.getRange(1, 1, 1, header.length).setValues([header]);
  sheet.getRange(2, 1, nilai.length, header.length).setValues(nilai);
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
