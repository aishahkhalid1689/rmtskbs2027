const test = require('node:test');
const assert = require('node:assert');
const { createBackend } = require('./mock-apps-script');

function ready() {
  const b = createBackend();
  b.ctx.setupSystem();
  return b;
}
const salah = (pin) => (pin === '000000' ? '111111' : '000000');

test('Fasa 0: tab, header, seed dan dua PIN wujud', () => {
  const b = ready();
  assert.deepStrictEqual(Object.keys(b.sheets), ['Murid', 'Rehat', 'Kelas', 'Guru', 'Sesi', 'Kehadiran']);
  assert.strictEqual(b.sheets.Rehat.rows.length, 3);
  const pins = b.pins();
  assert.match(pins.guru, /^\d{6}$/);
  assert.match(pins.admin, /^\d{6}$/);
  assert.notStrictEqual(pins.guru, pins.admin);
  assert.ok(!JSON.stringify(b.sheets).includes(pins.guru));
  assert.ok(!Object.values(b.props).includes(pins.guru));
});

test('Fasa 0: dijalankan semula tidak menukar PIN atau data', () => {
  const b = ready();
  const before = JSON.stringify([b.props, b.sheets.Rehat.rows]);
  b.ctx.setupSystem();
  assert.strictEqual(JSON.stringify([b.props, b.sheets.Rehat.rows]), before);
});

test('F-01: PIN betul dapat token dan bootstrap; PIN salah ditolak', () => {
  const b = ready();
  const pins = b.pins();
  assert.strictEqual(b.call({ action: 'login', role: 'guru', pin: salah(pins.guru) }).code, 'PIN');
  const login = b.call({ action: 'login', role: 'guru', pin: pins.guru });
  assert.ok(login.ok);
  b.sheets.Guru.rows.push(['G1', 'Cikgu Ujian', true], ['G2', 'Tidak Aktif', false]);
  const data = b.call({ action: 'bootstrap', token: login.token });
  assert.deepStrictEqual(data.guru, [{ id: 'G1', nama: 'Cikgu Ujian' }]);
  assert.strictEqual(data.rehat.length, 2);
});

test('F-01: tanpa token, token diubah, luput atau PIN ditukar ditolak', () => {
  const b = ready();
  const { token } = b.call({ action: 'login', role: 'guru', pin: b.pins().guru });
  assert.strictEqual(b.call({ action: 'bootstrap' }).code, 'TOKEN');
  const palsu = Buffer.from(JSON.stringify({ r: 'admin', v: 1, exp: 9999999999 })).toString('base64url');
  assert.strictEqual(b.call({ action: 'bootstrap', token: palsu + '.' + token.split('.')[1] }).code, 'TOKEN');
  b.ctx.resetPin();
  assert.strictEqual(b.call({ action: 'bootstrap', token }).code, 'TOKEN');
  const baru = b.call({ action: 'login', role: 'guru', pin: b.pins().guru }).token;
  b.advance(365 * 24 * 60 * 60 + 1);
  assert.strictEqual(b.call({ action: 'bootstrap', token: baru }).code, 'TOKEN');
});

test('F-02: PIN guru tidak boleh masuk admin; token admin luput 2 jam', () => {
  const b = ready();
  const pins = b.pins();
  assert.strictEqual(b.call({ action: 'login', role: 'admin', pin: pins.guru }).code, 'PIN');
  const { token } = b.call({ action: 'login', role: 'admin', pin: pins.admin });
  assert.strictEqual(b.call({ action: 'bootstrap', token }).role, 'admin');
  b.advance(2 * 60 * 60 + 1);
  assert.strictEqual(b.call({ action: 'bootstrap', token }).code, 'TOKEN');
});

test('PIN salah 10 kali dikunci 15 minit, kemudian dibuka', () => {
  const b = ready();
  const pin = b.pins().guru;
  const cuba = (p) => b.call({ action: 'login', role: 'guru', pin: p });
  for (let i = 1; i <= 9; i++) assert.strictEqual(cuba(salah(pin)).code, 'PIN');
  assert.strictEqual(cuba(salah(pin)).code, 'KUNCI');
  assert.strictEqual(cuba(pin).code, 'KUNCI');
  b.advance(15 * 60 + 1);
  assert.ok(cuba(pin).ok);
});

function admin(b) {
  return b.call({ action: 'login', role: 'admin', pin: b.pins().admin }).token;
}
const murid = (n) => Array.from({ length: n }, (_, i) => ({ nama: 'Murid ' + i, kelas: i % 2 ? '1 Bestari' : '2 Amanah' }));

test('F-02: token guru ditolak untuk semua tindakan admin', () => {
  const b = ready();
  const { token } = b.call({ action: 'login', role: 'guru', pin: b.pins().guru });
  for (const action of ['uploadMurid', 'saveRehat', 'saveKelas', 'saveGuru', 'changePin']) {
    assert.strictEqual(b.call({ action, token, rows: murid(1) }).code, 'DILARANG', action);
  }
  assert.strictEqual(b.sheets.Murid.rows.length, 1);
});

test('F-03: 120 murid, muat naik semula tiada pendua, yang hilang dinyahaktifkan', () => {
  const b = ready();
  const token = admin(b);
  const pratonton = b.call({ action: 'uploadMurid', token, rows: murid(120), pratonton: true });
  assert.strictEqual(pratonton.ringkasan.baharu, 120);
  assert.strictEqual(b.sheets.Murid.rows.length, 1);

  assert.strictEqual(b.call({ action: 'uploadMurid', token, rows: murid(120) }).murid.length, 120);
  const lagi = b.call({ action: 'uploadMurid', token, rows: murid(120) });
  assert.deepStrictEqual([lagi.ringkasan.baharu, lagi.ringkasan.dikekalkan], [0, 120]);
  assert.strictEqual(b.sheets.Murid.rows.length, 121);
  assert.strictEqual(b.sheets.Kelas.rows.length, 3);

  const kurang = b.call({ action: 'uploadMurid', token, rows: murid(100) });
  assert.strictEqual(kurang.ringkasan.dinyahaktifkan.length, 20);
  assert.strictEqual(kurang.murid.length, 100);
  assert.strictEqual(b.sheets.Murid.rows.length, 121);
  assert.strictEqual(b.call({ action: 'uploadMurid', token, rows: murid(120) }).murid.length, 120);
});

test('F-03: input tidak sah ditolak dan formula dineutralkan', () => {
  const b = ready();
  const token = admin(b);
  const naik = (rows) => b.call({ action: 'uploadMurid', token, rows });
  assert.strictEqual(naik([]).code, 'INPUT');
  assert.strictEqual(naik(murid(2001)).code, 'INPUT');
  assert.strictEqual(naik([{ nama: 'Ali', kelas: '' }]).code, 'INPUT');
  assert.strictEqual(naik([{ nama: 'Ali', kelas: '1A' }, { nama: ' ali ', kelas: '1a' }]).code, 'INPUT');
  assert.strictEqual(naik([{ nama: '=HYPERLINK("x")', kelas: '1A' }]).murid[0].nama, 'HYPERLINK("X")');
});

test('F-04 dan F-05: waktu rehat, kelas dan guru', () => {
  const b = ready();
  const token = admin(b);
  b.call({ action: 'uploadMurid', token, rows: murid(4) });
  const baru = b.call({ action: 'saveRehat', token, rehat: { nama: 'Rehat 3', masa: '10:30' } });
  const r3 = baru.rehat.find((r) => r.nama === 'Rehat 3');
  assert.strictEqual(r3.masa, '10:30');
  const set = b.call({ action: 'saveKelas', token, senarai: [{ kelas: '1 BESTARI', rehat_id: r3.id }] });
  assert.strictEqual(set.kelas.find((k) => k.kelas === '1 BESTARI').rehat_id, r3.id);
  assert.strictEqual(b.call({ action: 'saveKelas', token, senarai: [{ kelas: '9 X', rehat_id: 'R1' }] }).code, 'INPUT');
  const mati = b.call({ action: 'saveRehat', token, rehat: { id: r3.id, nama: 'Rehat 3', aktif: false } });
  assert.strictEqual(mati.kelas.find((k) => k.kelas === '1 BESTARI').rehat_id, '');
  assert.strictEqual(mati.semuaRehat.length, 3);

  const g = b.call({ action: 'saveGuru', token, guru: { nama: 'Cikgu A' } });
  assert.strictEqual(g.guru.length, 1);
  assert.strictEqual(b.call({ action: 'saveGuru', token, guru: { nama: 'cikgu a' } }).code, 'INPUT');
  const off = b.call({ action: 'saveGuru', token, guru: { id: g.guru[0].id, nama: 'Cikgu A', aktif: false } });
  assert.deepStrictEqual([off.guru.length, off.semuaGuru.length], [0, 1]);
});

test('F-02: tukar PIN membatalkan token lama; PIN guru dan admin mesti berbeza', () => {
  const b = ready();
  const token = admin(b);
  const pins = b.pins();
  assert.strictEqual(b.call({ action: 'changePin', token, role: 'guru', pin: pins.admin }).code, 'INPUT');
  assert.strictEqual(b.call({ action: 'changePin', token, role: 'guru', pin: '12' }).code, 'INPUT');
  const baharu = pins.admin === '246810' ? '135791' : '246810';
  assert.ok(b.call({ action: 'changePin', token, role: 'guru', pin: baharu }).ok);
  assert.strictEqual(b.call({ action: 'bootstrap', token }).code, 'TOKEN');
  assert.ok(b.call({ action: 'login', role: 'guru', pin: baharu }).ok);
});

test('F-13: 800 murid, guru pilih, tambah dan buang; muat naik semula kekalkan pilihan RMT', () => {
  const b = ready();
  const ta = admin(b);
  const naik = b.call({ action: 'uploadMurid', token: ta, rows: murid(800) });
  assert.strictEqual(naik.murid.length, 800);
  assert.ok(naik.murid.every((m) => m.rmt === false));

  const token = b.call({ action: 'login', role: 'guru', pin: b.pins().guru }).token;
  const [m1, m2] = naik.murid;
  let r = b.call({ action: 'setRmt', token, tambah: [m1.id, m2.id] });
  assert.strictEqual(r.murid.filter((m) => m.rmt).length, 2);
  r = b.call({ action: 'setRmt', token, buang: [m2.id] });
  assert.strictEqual(r.murid.filter((m) => m.rmt).length, 1);
  assert.strictEqual(b.call({ action: 'setRmt', token, tambah: ['tiada'] }).code, 'INPUT');
  assert.strictEqual(b.call({ action: 'uploadMurid', token: ta, rows: murid(800) })
    .murid.filter((m) => m.rmt).length, 1);

  r = b.call({ action: 'tambahMurid', token, nama: 'Baharu', kelas: '6 Cerdik', rmt: true });
  const baru = r.murid.find((m) => m.nama === 'BAHARU');
  assert.ok(baru.rmt && r.kelas.some((k) => k.kelas === '6 CERDIK'));
  assert.strictEqual(b.call({ action: 'tambahMurid', token, nama: 'baharu', kelas: '6 cerdik' }).code, 'INPUT');
  r = b.call({ action: 'buangMurid', token, id: baru.id });
  assert.ok(!r.murid.some((m) => m.id === baru.id));
  r = b.call({ action: 'tambahMurid', token, nama: 'Baharu', kelas: '6 Cerdik' });
  assert.strictEqual(r.murid.find((m) => m.nama === 'BAHARU').id, baru.id);
});

test('PIN 6-32 huruf dan angka boleh ditetapkan untuk guru dan admin', () => {
  const b = ready();
  let token = admin(b);
  for (const pin of ['abc12', 'abc 123', 'abc-1234', 'a'.repeat(33)]) {
    assert.strictEqual(b.call({ action: 'changePin', token, role: 'guru', pin }).code, 'INPUT', pin);
  }
  assert.ok(b.call({ action: 'changePin', token, role: 'admin', pin: 'AdminRMT2027' }).ok);
  token = b.call({ action: 'login', role: 'admin', pin: 'AdminRMT2027' }).token;
  assert.ok(b.call({ action: 'changePin', token, role: 'guru', pin: 'Kantin2027' }).ok);
  assert.ok(b.call({ action: 'login', role: 'guru', pin: 'Kantin2027' }).ok);
  assert.strictEqual(b.call({ action: 'login', role: 'guru', pin: 'kantin2027' }).code, 'PIN');
});

function sedia(n = 4) {
  const b = ready();
  const ta = admin(b);
  const up = b.call({ action: 'uploadMurid', token: ta, rows: murid(n) });
  b.call({ action: 'setRmt', token: ta, tambah: up.murid.map((m) => m.id) });
  b.call({ action: 'saveGuru', token: ta, guru: { nama: 'Cikgu A' } });
  const guru = b.call({ action: 'saveGuru', token: ta, guru: { nama: 'Cikgu B' } }).guru;
  const token = b.call({ action: 'login', role: 'guru', pin: b.pins().guru }).token;
  return { b, ta, token, guru, ids: up.murid.map((m) => m.id) };
}
const hari = (b, lepas) => new Date(b.ctx.Date.now() + 8 * 3600000 - lepas * 86400000).toISOString().slice(0, 10);
function hantar(x, token, extra) {
  return x.b.call(Object.assign({
    action: 'submitSesi', token, tarikh: hari(x.b, 0), rehat_id: 'R1', guru_id: x.guru[0].id, versi: 0,
    request_id: 'req-' + Math.random().toString(36).slice(2, 12),
    rekod: x.ids.map((id, i) => ({ murid_id: id, status: i ? 'HADIR' : 'TIDAK_HADIR' }))
  }, extra));
}

test('F-06: rekod masuk Sheet; hantaran berulang tidak berganda', () => {
  const x = sedia();
  assert.strictEqual(hantar(x, x.token, { request_id: 'sama-1234' }).versi, 1);
  assert.strictEqual(hantar(x, x.token, { request_id: 'sama-1234' }).versi, 1);
  assert.strictEqual(x.b.sheets.Sesi.rows.length, 2);
  assert.strictEqual(x.b.sheets.Kehadiran.rows.length, 5);
  const h = x.b.call({ action: 'getHarian', token: x.token, tarikh: hari(x.b, 0) });
  assert.strictEqual(h.sesi[0].oleh, 'Cikgu A');
  assert.strictEqual(h.sesi[0].rekod.filter((r) => r.status === 'TIDAK_HADIR').length, 1);
});

test('F-07: konflik tidak menimpa senyap; Ganti naikkan versi', () => {
  const x = sedia();
  hantar(x, x.token);
  const semua = x.ids.map((id) => ({ murid_id: id, status: 'HADIR' }));
  const k = hantar(x, x.token, { guru_id: x.guru[1].id, rekod: semua });
  assert.strictEqual(k.code, 'KONFLIK');
  assert.strictEqual(k.sesi.oleh, 'Cikgu A');
  assert.strictEqual(x.b.sheets.Kehadiran.rows[1][5], 'TIDAK_HADIR');
  assert.strictEqual(hantar(x, x.token, { guru_id: x.guru[1].id, rekod: semua, versi: k.sesi.versi }).versi, 2);
  assert.strictEqual(x.b.sheets.Kehadiran.rows[1][5], 'HADIR');
  assert.strictEqual(x.b.sheets.Kehadiran.rows.length, 5);
});

test('F-07: guru 3 hari diterima, 4 ditolak, admin bebas, masa depan ditolak', () => {
  const x = sedia();
  assert.ok(hantar(x, x.token, { tarikh: hari(x.b, 3) }).ok);
  assert.strictEqual(hantar(x, x.token, { tarikh: hari(x.b, 4) }).code, 'LEWAT');
  assert.strictEqual(hantar(x, x.token, { tarikh: hari(x.b, -1) }).code, 'INPUT');
  assert.ok(hantar(x, x.ta, { tarikh: hari(x.b, 30), guru_id: '' }).ok);
});

test('submitSesi menolak input tidak sah dan murid dua kali sehari', () => {
  const x = sedia();
  const satu = [{ murid_id: x.ids[0], status: 'HADIR' }];
  assert.strictEqual(hantar(x, x.token, { guru_id: 'tiada' }).code, 'GURU');
  assert.strictEqual(hantar(x, x.token, { rehat_id: 'R9' }).code, 'INPUT');
  assert.strictEqual(hantar(x, x.token, { tarikh: '2027-02-30' }).code, 'INPUT');
  assert.strictEqual(hantar(x, x.token, { rekod: [{ murid_id: 'x', status: 'HADIR' }] }).code, 'INPUT');
  assert.strictEqual(hantar(x, x.token, { rekod: [{ murid_id: x.ids[0], status: '=1' }] }).code, 'INPUT');
  assert.strictEqual(hantar(x, x.token, { rekod: satu.concat(satu) }).code, 'INPUT');
  assert.ok(hantar(x, x.token, { rekod: satu }).ok);
  assert.strictEqual(hantar(x, x.token, { rehat_id: 'R2', rekod: satu }).code, 'INPUT');
});

test('Sheet melebihi 1000 baris masih boleh ditulis', () => {
  const x = sedia(600);
  assert.ok(hantar(x, x.token, { tarikh: hari(x.b, 1) }).ok);
  assert.ok(hantar(x, x.token).ok);
  assert.strictEqual(x.b.sheets.Kehadiran.rows.length, 1201);
  const lagi = Array.from({ length: 700 }, (_, i) => ({ nama: 'Baru ' + i, kelas: '3 Cerdik' }));
  assert.ok(x.b.call({ action: 'uploadMurid', token: x.ta, rows: lagi }).ok);
  assert.strictEqual(x.b.sheets.Murid.rows.length, 1301);
});

test('F-10: 10 murid, 5 hari, 5 kali tidak hadir = 90.0%', () => {
  const x = sedia(10);
  for (let d = 0; d < 5; d++) {
    assert.ok(hantar(x, x.ta, {
      tarikh: '2026-12-' + (10 + d),
      rekod: x.ids.map((id, i) => ({ murid_id: id, status: i === d ? 'TIDAK_HADIR' : 'HADIR' }))
    }).ok);
  }
  const r = x.b.call({ action: 'getBulanan', token: x.token, bulan: '2026-12' });
  assert.deepStrictEqual(r.keseluruhan, { hadir: 45, jumlah: 50 });
  assert.strictEqual(r.hari, 5);
  assert.strictEqual(r.murid.length, 10);
  assert.strictEqual(r.murid.filter((m) => m.hadir === 4 && m.jumlah === 5).length, 5);
  assert.strictEqual(r.kelas.reduce((n, k) => n + k.jumlah, 0), 50);
  assert.strictEqual(x.b.call({ action: 'getBulanan', token: x.token, bulan: '2026-11' }).keseluruhan.jumlah, 0);
  assert.strictEqual(x.b.call({ action: 'getBulanan', token: x.token, bulan: '2026-13' }).code, 'INPUT');
  assert.strictEqual(x.b.call({ action: 'getBulanan', bulan: '2026-12' }).code, 'TOKEN');
});
