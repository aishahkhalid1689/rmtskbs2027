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
