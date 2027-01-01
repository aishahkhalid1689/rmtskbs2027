/* e-RMT: Fasa 1 (S-01, S-07 dan navigasi). Rujuk docs/03-AFD.md dan 04-DBD.md. */
(function () {
  'use strict';

  var API_URL = (window.ERMT_CONFIG || {}).API_URL;
  var KUNCI = { guru: 'ermt_token_guru', admin: 'ermt_token_admin', nama: 'ermt_guru' };
  var app = document.getElementById('app');
  var memuat = document.getElementById('memuat');
  var data = null; // hasil bootstrap, dalam ingatan sahaja (cache offline: Fasa 4)

  // Ikon garisan gaya Lucide
  var IKON = {
    dashboard: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
    kehadiran: 'M9 11l3 3L22 4M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11',
    laporan: 'M3 3v18h18M8 17v-5M13 17V8M18 17v-9',
    murid: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75',
    tetapan: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
    mangkuk: 'M3 11h18a9 9 0 01-18 0zM8 7c-1-1.5 1-2.5 0-4M12 7c-1-1.5 1-2.5 0-4M16 7c-1-1.5 1-2.5 0-4'
  };

  var SKRIN = {
    dashboard: { tajuk: 'Dashboard', fasa: 'Fasa 5' },
    kehadiran: { tajuk: 'Kehadiran', fasa: 'Fasa 3' },
    laporan: { tajuk: 'Laporan', fasa: 'Fasa 5' },
    murid: { tajuk: 'Murid RMT', fasa: 'Fasa 2' },
    tetapan: { tajuk: 'Tetapan', fasa: 'Fasa 2', admin: true }
  };

  /* ---------- Bantuan ---------- */

  // Semua teks dimasukkan sebagai text node, jadi nama dari Sheet tidak jadi HTML
  function el(tag, attr, anak) {
    var node = document.createElement(tag);
    Object.keys(attr || {}).forEach(function (k) {
      if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attr[k]);
      else node.setAttribute(k, attr[k]);
    });
    [].concat(anak || []).forEach(function (a) {
      if (a != null) node.append(a);
    });
    return node;
  }

  function ikon(nama, kelas) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    var attr = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
      'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
    Object.keys(attr).forEach(function (k) { svg.setAttribute(k, attr[k]); });
    if (kelas) svg.setAttribute('class', kelas);
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('d', IKON[nama]);
    svg.append(path);
    return svg;
  }

  function simpan(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  function ambil(k) {
    try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; }
  }
  function buang(k) { localStorage.removeItem(k); }

  // Token admin yang masih sah didahulukan, kemudian token guru
  function sesi() {
    var kini = Date.now() / 1000;
    var roles = ['admin', 'guru'];
    for (var i = 0; i < roles.length; i++) {
      var s = ambil(KUNCI[roles[i]]);
      if (s && s.exp > kini) return s;
      if (s) buang(KUNCI[roles[i]]);
    }
    return null;
  }

  // Content-Type text/plain supaya tiada preflight CORS (TRD 6)
  function api(badan) {
    if (!API_URL) return Promise.reject(new Error('URL API belum diisi dalam config.js.'));
    memuat.hidden = false;
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(badan)
    })
      .then(function (r) { return r.json(); })
      .catch(function () {
        throw new Error('Tidak dapat hubungi server. Perlu internet.');
      })
      .finally(function () { memuat.hidden = true; });
  }

  function muatData() {
    var s = sesi();
    if (!s) return Promise.resolve(false);
    return api({ action: 'bootstrap', token: s.token }).then(function (r) {
      if (r.ok) { data = r; return true; }
      if (r.code === 'TOKEN') {
        buang(KUNCI[s.role]);
        pergi(s.role === 'admin' ? 'admin' : 'masuk');
        return false;
      }
      throw new Error(r.message);
    });
  }

  function pergi(nama) {
    if (location.hash === '#' + nama) papar();
    else location.hash = nama;
  }

  function keluar() {
    Object.keys(KUNCI).forEach(function (k) { buang(KUNCI[k]); });
    data = null;
    pergi('masuk');
  }

  /* ---------- S-01 dan S-07 ---------- */

  function skrinPin(role) {
    var mesej = el('p', { class: 'ralat', role: 'alert' });
    var input = el('input', { type: 'password', inputmode: 'numeric', pattern: '[0-9]*',
      maxlength: '6', autocomplete: 'off', 'aria-label': 'PIN 6 digit', required: '' });
    var butang = el('button', { type: 'submit' }, 'Masuk');

    function hantar(e) {
      e.preventDefault();
      mesej.textContent = '';
      butang.disabled = true;
      api({ action: 'login', role: role, pin: input.value })
        .then(function (r) {
          if (!r.ok) { mesej.textContent = r.message; input.value = ''; input.focus(); return; }
          simpan(KUNCI[role], { role: r.role, token: r.token, exp: r.exp });
          data = null;
          pergi(role === 'admin' ? 'murid' : 'nama');
        })
        .catch(function (err) { mesej.textContent = err.message; })
        .finally(function () { butang.disabled = false; });
    }

    var lain = role === 'admin'
      ? el('button', { type: 'button', class: 'sekunder', onclick: function () { pergi(sesi() ? 'dashboard' : 'masuk'); } }, 'Kembali')
      : el('button', { type: 'button', class: 'sekunder', onclick: function () { pergi('admin'); } }, 'Log masuk admin');

    app.replaceChildren(el('main', { class: 'masuk' },
      el('form', { class: 'kad', onsubmit: hantar }, [
        ikon('mangkuk', 'logo'),
        el('h1', {}, role === 'admin' ? 'PIN Admin' : 'e-RMT'),
        el('p', { class: 'nota' }, role === 'admin'
          ? 'Untuk admin sahaja.' : 'SK Batu Sembilan. Masukkan PIN guru.'),
        input, mesej, butang, lain
      ])));
    input.focus();
  }

  function skrinNama() {
    var isi = el('div', { class: 'senarai-nama' });
    var mesej = el('p', { class: 'ralat', role: 'alert' });
    app.replaceChildren(el('main', { class: 'masuk' },
      el('div', { class: 'kad' }, [
        el('h2', {}, 'Pilih nama anda'), mesej, isi,
        el('button', { class: 'sekunder', onclick: keluar }, 'Keluar')
      ])));

    muatData().then(function (ok) {
      if (!ok) return;
      if (!data.guru.length) {
        mesej.textContent = 'Tiada nama guru. Minta admin tambah.';
        isi.append(el('button', { onclick: function () { skrinNama(); } }, 'Cuba lagi'));
        return;
      }
      data.guru.forEach(function (g) {
        isi.append(el('button', { class: 'sekunder', onclick: function () {
          simpan(KUNCI.nama, g);
          pergi('dashboard');
        } }, g.nama));
      });
    }).catch(function (err) {
      mesej.textContent = err.message;
      isi.append(el('button', { onclick: function () { skrinNama(); } }, 'Cuba lagi'));
    });
  }

  /* ---------- Rangka selepas masuk ---------- */

  function rangka(nama) {
    var s = sesi();
    var guru = ambil(KUNCI.nama);
    var info = SKRIN[nama];

    var menu = el('nav', { 'aria-label': 'Menu utama' });
    Object.keys(SKRIN).forEach(function (k) {
      if (SKRIN[k].admin && s.role !== 'admin') return;
      var pautan = el('a', { href: '#' + k }, [ikon(k), SKRIN[k].tajuk]);
      if (k === nama) pautan.setAttribute('aria-current', 'page');
      menu.append(pautan);
    });

    var tindakan = el('div', { class: 'tindakan' }, [
      s.role === 'admin' ? null
        : el('button', { class: 'sekunder', onclick: function () { pergi('admin'); } }, 'Admin'),
      el('button', { class: 'sekunder', onclick: keluar }, 'Keluar')
    ]);

    var status = el('p', { class: 'nota', role: 'status' });
    var badan = [];
    if (nama === 'dashboard') {
      badan.push(el('div', { class: 'banner' }, [
        el('h1', {}, 'Ringkasan hari ini'),
        el('p', {}, guru ? 'Guru bertugas: ' + guru.nama : 'Mod admin')
      ]));
      badan.push(el('p', {}, el('button', { class: 'sekunder', onclick: function () { pergi('nama'); } },
        guru ? 'Tukar nama' : 'Pilih nama')));
    } else {
      badan.push(el('h1', {}, info.tajuk));
    }
    badan.push(el('div', { class: 'kad' }, [
      el('p', {}, 'Skrin ini akan dibina pada ' + info.fasa + '.'), status
    ]));

    app.replaceChildren(
      menu,
      el('div', { class: 'dengan-nav' }, el('main', { class: 'kandungan' }, [
        el('header', { class: 'atas' }, [
          el('span', { class: 'jenama' }, s.role === 'admin' ? 'e-RMT (Admin)' : 'e-RMT'),
          tindakan
        ])
      ].concat(badan))));

    function ringkas() {
      status.textContent = 'Data diterima: ' + data.murid.length + ' murid, ' +
        data.rehat.length + ' waktu rehat, ' + data.guru.length + ' guru.';
    }
    if (data) ringkas();
    else muatData().then(function (ok) { if (ok) ringkas(); })
      .catch(function (err) { status.textContent = err.message; });
  }

  /* ---------- Laluan ---------- */

  function papar() {
    var nama = location.hash.slice(1);
    var s = sesi();

    if (nama === 'admin') return skrinPin('admin');
    if (!s) {
      if (nama !== 'masuk') return pergi('masuk');
      return skrinPin('guru');
    }
    if (nama === 'nama') return skrinNama();
    if (s.role === 'guru' && !ambil(KUNCI.nama)) return pergi('nama');
    if (!SKRIN[nama]) return pergi('dashboard');
    if (SKRIN[nama].admin && s.role !== 'admin') return pergi('admin');
    rangka(nama);
  }

  window.addEventListener('hashchange', papar);
  papar();
})();
