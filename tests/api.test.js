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
