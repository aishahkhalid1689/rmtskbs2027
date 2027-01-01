/* e-RMT: Fasa 1-3 (S-01, S-03, S-05, S-06, S-07 dan navigasi). Rujuk docs/03-AFD.md dan 04-DBD.md. */
(function () {
  'use strict';

  var API_URL = (window.ERMT_CONFIG || {}).API_URL;
  var KUNCI = { guru: 'ermt_token_guru', admin: 'ermt_token_admin', nama: 'ermt_guru' };
  var app = document.getElementById('app');
  var memuat = document.getElementById('memuat');
  var pesan = ''; // mesej status selepas simpan
  var pilihan = {}; // id murid -> rmt, belum disimpan
  var paparan = ''; // penapis kelas pada skrin Murid RMT
  var pilihTarikh = ''; // S-03
  var pilihRehat = '';
  var draf = {}; // tarikh_rehat -> {murid_id: status}, belum dihantar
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
    pilihan = {};
    paparan = '';
    pilihTarikh = pilihRehat = '';
    draf = {};
    pergi('masuk');
  }

  /* ---------- S-01 dan S-07 ---------- */

  function skrinPin(role) {
    var mesej = el('p', { class: 'ralat', role: 'alert' });
    var input = el('input', { type: 'password', maxlength: '32', autocomplete: 'off',
      autocapitalize: 'none', spellcheck: 'false', 'aria-label': 'PIN', required: '' });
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

  /* ---------- Tindakan ---------- */

  function tindakan(action, isi) {
    var s = sesi();
    if (!s) { pergi('masuk'); return Promise.reject(new Error('Sila masuk PIN.')); }
    return api(Object.assign({ action: action, token: s.token }, isi)).then(function (r) {
      if (r.ok) return r;
      if (r.code === 'TOKEN') { buang(KUNCI[s.role]); pergi(s.role === 'admin' ? 'admin' : 'masuk'); }
      throw new Error(r.message);
    });
  }

  // Simpan, ambil data terkini, lukis semula skrin
  function simpanDanPapar(action, isi, mesej, status, butang) {
    butang.disabled = true;
    status.textContent = '';
    status.className = 'nota';
    return tindakan(action, isi).then(function (r) {
      data = r;
      if (action === 'setRmt') pilihan = {};
      pesan = mesej;
      papar();
    }).catch(function (err) {
      butang.disabled = false;
      status.className = 'ralat';
      status.textContent = err.message;
    });
  }

  function banding(a, b) { return a.localeCompare(b, 'ms', { numeric: true }); }

  function kelasTanpaRehat() {
    return data.kelas.filter(function (k) {
      return !k.rehat_id && data.murid.some(function (m) { return m.rmt && m.kelas === k.kelas; });
    }).map(function (k) { return k.kelas; }).sort(banding);
  }

  function amaranKelas() {
    var tiada = kelasTanpaRehat();
    if (!tiada.length) return null;
    return el('p', { class: 'amaran', role: 'status' },
      'Amaran: kelas belum ada waktu rehat: ' + tiada.join(', '));
  }

  /* ---------- S-03 Kehadiran ---------- */

  function hariIni() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
  }

  function bezaHari(dari, hingga) {
    return Math.round((Date.parse(hingga) - Date.parse(dari)) / 86400000);
  }

  function idRawak() {
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  function skrinKehadiran() {
    var s = sesi();
    var kini = hariIni();
    var tarikh = el('input', { type: 'date', max: kini, 'aria-label': 'Tarikh' });
    tarikh.value = pilihTarikh || kini;
    if (!data.rehat.length) return [el('div', { class: 'kad' }, 'Tiada waktu rehat. Minta admin tetapkan.')];
    var rehat = el('select', { 'aria-label': 'Waktu rehat' }, data.rehat.map(function (r) {
      return el('option', { value: r.id }, r.nama + (r.masa ? ' (' + r.masa + ')' : ''));
    }));
    rehat.value = pilihRehat || data.rehat[0].id;
    if (rehat.selectedIndex < 0) rehat.selectedIndex = 0;
    var isi = el('div', { class: 'isi' });
    var giliran = 0;

    function muat() {
      pilihTarikh = tarikh.value || kini;
      pilihRehat = rehat.value;
      var no = ++giliran;
      var t = pilihTarikh, r = pilihRehat;
      isi.replaceChildren(el('p', { class: 'nota' }, 'Sedang memuatkan'));
      tindakan('getHarian', { tarikh: t }).then(function (hasil) {
        if (no === giliran && isi.isConnected) lukisSesi(isi, t, r, hasil.sesi, muat);
      }).catch(function (err) {
        if (no !== giliran) return;
        isi.replaceChildren(el('p', { class: 'ralat', role: 'alert' }, err.message),
          el('button', { onclick: muat }, 'Cuba lagi'));
      });
    }

    tarikh.addEventListener('change', muat);
    rehat.addEventListener('change', muat);
    muat();
    return [amaranKelas(), el('div', { class: 'baris' }, [tarikh, rehat]), isi];
  }

  function lukisSesi(isi, tarikh, rehatId, semuaSesi, muatSemula, mod) {
    var s = sesi();
    var guru = ambil(KUNCI.nama);
    var kunci = tarikh + '_' + rehatId;
    var rekodSesi = semuaSesi.filter(function (x) { return x.rehat_id === rehatId; })[0];
    var kini = hariIni();
    var lewat = s.role !== 'admin' && bezaHari(tarikh, kini) > 3;
    var olehLain = rekodSesi && s.role !== 'admin' && guru && rekodSesi.oleh_id !== guru.id;
    if (!mod) mod = lewat ? 'baca' : olehLain ? 'tanya' : 'ubah';

    // Senarai: rekod sedia ada, ditambah murid RMT semasa (rekod baharu atau hari ini)
    var rehatKelas = {};
    data.kelas.forEach(function (k) { rehatKelas[k.kelas] = k.rehat_id; });
    var sudah = {};
    semuaSesi.forEach(function (x) { x.rekod.forEach(function (m) { sudah[m.murid_id] = true; }); });
    var senarai = rekodSesi ? rekodSesi.rekod.slice() : [];
    if (!rekodSesi || tarikh === kini) {
      data.murid.forEach(function (m) {
        if (m.rmt && rehatKelas[m.kelas] === rehatId && !sudah[m.id]) {
          senarai.push({ murid_id: m.id, nama: m.nama, kelas: m.kelas, status: 'HADIR' });
        }
      });
    }
    senarai.sort(function (x, y) { return banding(x.kelas, y.kelas) || banding(x.nama, y.nama); });

    var atas = [];
    if (rekodSesi) {
      atas.push(el('p', { class: 'amaran', role: 'status' },
        'Sudah direkodkan oleh ' + rekodSesi.oleh + (rekodSesi.masa ? ' pada ' + rekodSesi.masa : '') + '.'));
    }
    if (lewat) atas.push(el('p', { class: 'nota' }, 'Rekod melebihi 3 hari: baca sahaja. Hubungi admin.'));

    if (mod === 'tanya') {
      atas.push(el('div', { class: 'baris' }, [
        el('button', { class: 'sekunder', onclick: function () {
          lukisSesi(isi, tarikh, rehatId, semuaSesi, muatSemula, 'baca');
        } }, 'Lihat rekod'),
        el('button', { onclick: function () {
          lukisSesi(isi, tarikh, rehatId, semuaSesi, muatSemula, 'ubah');
        } }, 'Ganti')
      ]));
      isi.replaceChildren.apply(isi, atas);
      return;
    }

    if (!senarai.length) {
      isi.replaceChildren.apply(isi, atas.concat(
        el('div', { class: 'kad' }, 'Tiada murid untuk waktu rehat ini.')));
      return;
    }

    var ubahan = draf[kunci] = draf[kunci] || {};
    var status = el('p', { role: 'status' });
    var kira = el('strong', {});
    var hantarButang = el('button', {}, rekodSesi ? 'Kemas kini' : 'Hantar');
    var requestId = '';

    function statusMurid(m) { return ubahan[m.murid_id] || m.status; }
    function jumlah() {
      var tiada = senarai.filter(function (m) { return statusMurid(m) === 'TIDAK_HADIR'; }).length;
      return (senarai.length - tiada) + ' hadir, ' + tiada + ' tidak hadir';
    }

    var kumpulan = [];
    var kelasSemasa = null, kad = null;
    senarai.forEach(function (m) {
      if (m.kelas !== kelasSemasa) {
        kelasSemasa = m.kelas;
        kad = el('section', { class: 'kad' }, el('h3', {}, m.kelas));
        kumpulan.push(kad);
      }
      var label = el('span', { class: 'tanda' });
      var butang = el('button', { type: 'button', class: 'hadir' }, [el('span', {}, m.nama), label]);
      function lukis() {
        var tiada = statusMurid(m) === 'TIDAK_HADIR';
        butang.setAttribute('aria-pressed', String(tiada));
        label.textContent = tiada ? '\u2715 Tidak hadir' : '\u2713 Hadir';
      }
      if (mod === 'baca') butang.disabled = true;
      butang.addEventListener('click', function () {
        ubahan[m.murid_id] = statusMurid(m) === 'HADIR' ? 'TIDAK_HADIR' : 'HADIR';
        requestId = '';
        lukis();
        kira.textContent = jumlah();
      });
      lukis();
      kad.append(butang);
    });
    kira.textContent = jumlah();

    function hantar(versi) {
      // request_id sama digunakan jika cubaan diulang tanpa perubahan
      requestId = requestId || idRawak();
      hantarButang.disabled = true;
      status.className = 'nota';
      status.textContent = 'Sedang menghantar';
      var s2 = sesi();
      if (!s2) { pergi('masuk'); return; }
      api({
        action: 'submitSesi', token: s2.token, tarikh: tarikh, rehat_id: rehatId,
        guru_id: guru ? guru.id : '', versi: versi, request_id: requestId,
        rekod: senarai.map(function (m) { return { murid_id: m.murid_id, status: statusMurid(m) }; })
      }).then(function (r) {
        if (r.ok) {
          delete draf[kunci];
          pesan = 'Rekod disimpan: ' + jumlah() + '.';
          papar();
          return;
        }
        if (r.code === 'TOKEN') { buang(KUNCI[s2.role]); pergi(s2.role === 'admin' ? 'admin' : 'masuk'); return; }
        if (r.code === 'GURU') { buang(KUNCI.nama); pergi('nama'); return; }
        if (r.code === 'KONFLIK') { konflik(r.sesi); return; }
        throw new Error(r.message);
      }).catch(function (err) {
        hantarButang.disabled = false;
        hantarButang.textContent = 'Cuba lagi';
        status.className = 'ralat';
        status.textContent = err.message + ' Tandaan anda belum dihantar.';
      });
    }

    // Orang lain menghantar sesi yang sama semasa kita menanda
    function konflik(terkini) {
      status.className = 'ralat';
      status.textContent = 'Sesi ini sudah direkodkan oleh ' + terkini.oleh +
        (terkini.masa ? ' pada ' + terkini.masa : '') + '.';
      status.append(el('span', { class: 'baris' }, [
        el('button', { type: 'button', class: 'sekunder', onclick: function () {
          delete draf[kunci];
          muatSemula();
        } }, 'Lihat rekod'),
        el('button', { type: 'button', onclick: function () { hantar(terkini.versi); } }, 'Ganti')
      ]));
    }

    hantarButang.addEventListener('click', function () {
      if (window.confirm(jumlah() + '. Hantar rekod?')) hantar(rekodSesi ? rekodSesi.versi : 0);
    });

    var bawah = el('div', { class: 'bar-simpan baris' }, [kira, mod === 'baca' ? null : hantarButang]);
    isi.replaceChildren.apply(isi, atas.concat(kumpulan, status, bawah));
  }

  /* ---------- S-05 Murid RMT ---------- */

  function skrinMurid(admin) {
    var badan = [amaranKelas()];
    if (admin && kelasTanpaRehat().length) {
      badan.push(el('p', {}, el('a', { href: '#tetapan' }, 'Tetapkan di Tetapan')));
    }
    if (!data.murid.length) {
      badan.push(el('div', { class: 'kad' }, admin ? 'Muat naik senarai murid.'
        : 'Belum ada murid. Minta admin muat naik senarai.'));
    } else {
      badan.push(kadPilih());
    }
    badan.push(kadTambah());
    if (admin) badan.push(kadMuatNaik());
    return badan;
  }

  function senaraiKelas() {
    return data.kelas.map(function (k) { return k.kelas; }).sort(banding);
  }

  // Pilih murid RMT daripada senarai penuh
  function kadPilih() {
    var adaKini = {};
    data.murid.forEach(function (m) { adaKini[m.id] = m; });
    // Buang pilihan yang sudah tidak relevan
    Object.keys(pilihan).forEach(function (id) {
      if (!adaKini[id] || adaKini[id].rmt === pilihan[id]) delete pilihan[id];
    });

    var jumlahRmt = data.murid.filter(function (m) { return m.rmt; }).length;
    var kelas = el('select', { 'aria-label': 'Paparan' }, [
      el('option', { value: '' }, 'Murid RMT sahaja'), el('option', { value: '*' }, 'Semua kelas')
    ].concat(senaraiKelas().map(function (k) { return el('option', { value: k }, k); })));
    kelas.value = paparan;
    if (kelas.selectedIndex < 0) kelas.value = paparan = '';
    var cari = el('input', { type: 'search', placeholder: 'Cari nama atau kelas', 'aria-label': 'Cari murid' });
    var senarai = el('div', {});
    var status = el('p', { role: 'status' });
    var kira = el('span', {});
    var simpanButang = el('button', {}, 'Simpan pilihan');
    var batal = el('button', { class: 'sekunder' }, 'Batal');
    var bar = el('div', { class: 'bar-simpan baris' }, [kira, simpanButang, batal]);

    function kemasBar() {
      var n = Object.keys(pilihan).length;
      bar.hidden = !n;
      kira.textContent = n + ' perubahan belum disimpan';
    }

    function baris(m) {
      var kotak = el('input', { type: 'checkbox' });
      kotak.checked = m.id in pilihan ? pilihan[m.id] : m.rmt;
      kotak.addEventListener('change', function () {
        if (kotak.checked === m.rmt) delete pilihan[m.id];
        else pilihan[m.id] = kotak.checked;
        kemasBar();
      });
      var buangButang = el('button', { type: 'button', class: 'sekunder kecil',
        'aria-label': 'Buang ' + m.nama }, 'Buang');
      buangButang.addEventListener('click', function () {
        if (!window.confirm('Buang ' + m.nama + ' (' + m.kelas + ') daripada senarai murid sekolah?\n\n' +
          'Untuk keluarkan daripada RMT sahaja, tekan Batal dan nyahtanda kotaknya.')) return;
        simpanDanPapar('buangMurid', { id: m.id }, m.nama + ' telah dibuang.', status, buangButang);
      });
      return el('div', { class: 'murid' }, [
        el('label', {}, [kotak, el('span', {}, [m.nama, el('small', {}, m.kelas)])]),
        buangButang
      ]);
    }

    function lukis() {
      var q = cari.value.trim().toUpperCase();
      paparan = kelas.value;
      // Carian meliputi semua murid
      var tapis = data.murid.filter(function (m) {
        if (q) return (m.nama + ' ' + m.kelas).indexOf(q) >= 0;
        if (paparan === '') return m.rmt || pilihan[m.id];
        return paparan === '*' || m.kelas === paparan;
      }).sort(function (x, y) { return banding(x.kelas, y.kelas) || banding(x.nama, y.nama); });
      senarai.replaceChildren.apply(senarai, tapis.length ? tapis.map(baris)
        : [el('p', { class: 'nota' }, q ? 'Tiada murid dijumpai.' : 'Belum ada murid RMT. Pilih kelas untuk mula memilih.')]);
    }

    kelas.addEventListener('change', function () { cari.value = ''; lukis(); });
    cari.addEventListener('input', lukis);
    simpanButang.addEventListener('click', function () {
      var tambah = [], keluarkan = [];
      Object.keys(pilihan).forEach(function (id) { (pilihan[id] ? tambah : keluarkan).push(id); });
      simpanDanPapar('setRmt', { tambah: tambah, buang: keluarkan },
        'Disimpan: ' + tambah.length + ' dimasukkan, ' + keluarkan.length + ' dikeluarkan daripada RMT.',
        status, simpanButang);
    });
    batal.addEventListener('click', function () { pilihan = {}; kemasBar(); lukis(); });

    lukis();
    kemasBar();
    return el('section', { class: 'kad' }, [
      el('h2', {}, 'Pilih murid RMT'),
      el('p', {}, jumlahRmt + ' murid RMT daripada ' + data.murid.length + ' murid'),
      el('div', { class: 'baris' }, [kelas, cari]),
      senarai, status, bar
    ]);
  }

  function kadTambah() {
    var status = el('p', { role: 'status' });
    var nama = el('input', { type: 'text', maxlength: '100', required: '', placeholder: 'Nama murid', 'aria-label': 'Nama murid' });
    var kelas = el('input', { type: 'text', maxlength: '100', required: '', placeholder: 'Kelas', 'aria-label': 'Kelas', list: 'senarai-kelas' });
    var rmt = el('input', { type: 'checkbox' });
    rmt.checked = true;
    var butang = el('button', { type: 'submit' }, 'Tambah murid');
    return el('section', { class: 'kad' }, [
      el('h2', {}, 'Tambah murid'),
      el('form', { class: 'baris', onsubmit: function (e) {
        e.preventDefault();
        simpanDanPapar('tambahMurid', { nama: nama.value, kelas: kelas.value, rmt: rmt.checked },
          'Murid ditambah.', status, butang);
      } }, [nama, kelas, el('label', { class: 'pilih-rmt' }, [rmt, ' Murid RMT']), butang]),
      el('datalist', { id: 'senarai-kelas' }, senaraiKelas().map(function (k) { return el('option', { value: k }); })),
      status
    ]);
  }

  function muatPustakaExcel() {
    if (window.XLSX) return Promise.resolve();
    return new Promise(function (ok, gagal) {
      var skrip = el('script', { src: 'vendor/xlsx.full.min.js' });
      skrip.onload = ok;
      skrip.onerror = function () { skrip.remove(); gagal(new Error('Pembaca Excel gagal dimuatkan.')); };
      document.head.append(skrip);
    });
  }

  // Cari baris tajuk (NAMA atau NAMA MURID, dan KELAS), kemudian baca murid
  function bacaBaris(jadualExcel) {
    var kemas = function (v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toUpperCase(); };
    var mula = -1, lajurNama = -1, lajurKelas = -1;
    for (var i = 0; i < Math.min(jadualExcel.length, 10) && mula < 0; i++) {
      var tajuk = Array.from(jadualExcel[i] || [], kemas);
      lajurNama = tajuk.indexOf('NAMA') >= 0 ? tajuk.indexOf('NAMA') : tajuk.indexOf('NAMA MURID');
      lajurKelas = tajuk.indexOf('KELAS');
      if (lajurNama >= 0 && lajurKelas >= 0) mula = i + 1;
    }
    if (mula < 0) throw new Error('Lajur tidak lengkap. Perlu lajur NAMA dan KELAS.');

    var rows = [], masalah = [], ada = {};
    jadualExcel.slice(mula).forEach(function (baris, j) {
      var nama = kemas(baris[lajurNama]), kelas = kemas(baris[lajurKelas]);
      var no = mula + j + 1;
      if (!nama && !kelas) return;
      if (!nama || !kelas) masalah.push('Baris ' + no + ': ' + (nama ? 'tiada kelas (' + nama + ')' : 'tiada nama'));
      else if (ada[nama + '|' + kelas]) masalah.push('Baris ' + no + ': nama berganda (' + nama + ', ' + kelas + ')');
      else { ada[nama + '|' + kelas] = true; rows.push({ nama: nama, kelas: kelas }); }
    });
    return { rows: rows, masalah: masalah };
  }

  function kadMuatNaik() {
    var hasil = el('div', {});
    var status = el('p', { class: 'nota', role: 'status' });
    var fail = el('input', { type: 'file', accept: '.xlsx,.xls,.csv', 'aria-label': 'Fail senarai murid' });

    function gagal(err) { status.className = 'ralat'; status.textContent = err.message; }

    fail.addEventListener('change', function () {
      var f = fail.files[0];
      hasil.replaceChildren();
      status.textContent = '';
      status.className = 'nota';
      if (!f) return;
      var bacaan;
      muatPustakaExcel()
        .then(function () { return f.arrayBuffer(); })
        .then(function (isi) {
          var buku = window.XLSX.read(isi, { type: 'array' });
          bacaan = bacaBaris(window.XLSX.utils.sheet_to_json(
            buku.Sheets[buku.SheetNames[0]], { header: 1, raw: false, blankrows: true }));
          if (!bacaan.rows.length) throw new Error('Fail tiada murid.');
          return tindakan('uploadMurid', { rows: bacaan.rows, pratonton: true });
        })
        .then(function (r) { pratonton(bacaan, r.ringkasan); })
        .catch(gagal);
    });

    function pratonton(bacaan, ringkas) {
      var sahkan = el('button', {}, 'Sahkan');
      sahkan.addEventListener('click', function () {
        simpanDanPapar('uploadMurid', { rows: bacaan.rows },
          'Senarai disimpan: ' + bacaan.rows.length + ' murid.', status, sahkan);
      });
      var butiran = [
        el('h3', {}, 'Pratonton (belum disimpan)'),
        el('p', {}, ringkas.baharu + ' baharu, ' + ringkas.dikekalkan + ' dikekalkan, ' +
          ringkas.dinyahaktifkan.length + ' akan dinyahaktifkan, ' + bacaan.masalah.length + ' baris bermasalah.')
      ];
      if (bacaan.masalah.length) {
        butiran.push(el('p', { class: 'ralat' }, 'Baris bermasalah tidak akan disimpan:'),
          el('ul', {}, bacaan.masalah.map(function (m) { return el('li', {}, m); })));
      }
      if (ringkas.dinyahaktifkan.length) {
        butiran.push(el('p', {}, 'Akan dinyahaktifkan (tiada dalam fail):'),
          el('ul', {}, ringkas.dinyahaktifkan.map(function (m) { return el('li', {}, m.nama + ' (' + m.kelas + ')'); })));
      }
      butiran.push(el('div', { class: 'baris' }, [sahkan,
        el('button', { class: 'sekunder', onclick: function () { hasil.replaceChildren(); fail.value = ''; } }, 'Batal')]));
      hasil.replaceChildren.apply(hasil, butiran);
    }

    return el('section', { class: 'kad' }, [
      el('h2', {}, 'Muat naik semua murid sekolah'),
      el('p', { class: 'nota' }, 'Fail Excel dengan lajur NAMA dan KELAS (helaian pertama). Senarai penuh: murid yang tiada dalam fail dinyahaktifkan.'),
      fail, status, hasil
    ]);
  }

  /* ---------- S-06 Tetapan ---------- */

  // Satu baris borang untuk waktu rehat atau guru (baharu jika tiada id)
  function borangRekod(jenis, rekod, status) {
    var label = jenis === 'guru' ? 'Nama guru' : 'Nama waktu rehat';
    var nama = el('input', { type: 'text', maxlength: '100', required: '', 'aria-label': label, placeholder: label });
    nama.value = rekod.nama || '';
    var masa = null;
    if (jenis === 'rehat') {
      masa = el('input', { type: 'time', 'aria-label': 'Masa' });
      masa.value = rekod.masa || '';
    }
    var butang = el('button', { type: 'submit' }, rekod.id ? 'Simpan' : 'Tambah');

    function hantar(aktif, pencetus) {
      var isi = {};
      isi[jenis] = { id: rekod.id, nama: nama.value, aktif: aktif };
      if (masa) isi[jenis].masa = masa.value;
      simpanDanPapar(jenis === 'guru' ? 'saveGuru' : 'saveRehat', isi, 'Disimpan.', status, pencetus);
    }

    var togol = null;
    if (rekod.id) {
      togol = el('button', { type: 'button', class: 'sekunder' }, rekod.aktif ? 'Nyahaktif' : 'Aktifkan');
      togol.addEventListener('click', function () { hantar(!rekod.aktif, togol); });
    }

    return el('form', { class: 'baris' + (rekod.id && !rekod.aktif ? ' tidak-aktif' : ''),
      onsubmit: function (e) { e.preventDefault(); hantar(rekod.id ? rekod.aktif : true, butang); } },
      [nama, masa, butang, togol, rekod.id && !rekod.aktif ? el('span', { class: 'nota' }, 'Tidak aktif') : null]);
  }

  function kadKelas() {
    var status = el('p', { role: 'status' });
    if (!data.kelas.length) {
      return el('section', { class: 'kad' }, [el('h2', {}, 'Kelas'),
        el('p', {}, 'Kelas ditambah automatik selepas senarai murid dimuat naik.')]);
    }
    var pilihan = data.kelas.slice().sort(function (a, b) { return banding(a.kelas, b.kelas); }).map(function (k) {
      var pilih = el('select', {}, [el('option', { value: '' }, 'Belum ditetapkan')].concat(
        data.rehat.map(function (r) { return el('option', { value: r.id }, r.nama); })));
      pilih.value = k.rehat_id;
      return { kelas: k.kelas, pilih: pilih };
    });
    var butang = el('button', {}, 'Simpan kelas');
    butang.addEventListener('click', function () {
      simpanDanPapar('saveKelas', { senarai: pilihan.map(function (p) {
        return { kelas: p.kelas, rehat_id: p.pilih.value };
      }) }, 'Waktu rehat kelas disimpan.', status, butang);
    });
    return el('section', { class: 'kad' }, [el('h2', {}, 'Kelas')].concat(
      pilihan.map(function (p) { return el('label', { class: 'baris' }, [el('span', {}, p.kelas), p.pilih]); }),
      [status, butang]));
  }

  function kadPin() {
    var status = el('p', { role: 'status' });
    var role = el('select', { 'aria-label': 'Jenis PIN' }, [
      el('option', { value: 'guru' }, 'PIN guru'), el('option', { value: 'admin' }, 'PIN admin')]);
    var medan = function (label) {
      return el('input', { type: 'password', pattern: '[A-Za-z0-9]{6,32}', minlength: '6', maxlength: '32',
        title: '6 hingga 32 huruf atau angka', autocomplete: 'new-password', autocapitalize: 'none',
        spellcheck: 'false', required: '', 'aria-label': label, placeholder: label });
    };
    var pin = medan('PIN baharu');
    var ulang = medan('Ulang PIN baharu');
    var butang = el('button', { type: 'submit' }, 'Tukar PIN');

    function hantar(e) {
      e.preventDefault();
      status.className = 'ralat';
      if (pin.value !== ulang.value) { status.textContent = 'PIN tidak sepadan.'; return; }
      if (!window.confirm('Semua telefon perlu masuk PIN semula. Teruskan?')) return;
      butang.disabled = true;
      tindakan('changePin', { role: role.value, pin: pin.value }).then(function () {
        buang(KUNCI.guru);
        buang(KUNCI.admin);
        data = null;
        window.alert('PIN ditukar. Sila masuk semula.');
        pergi('admin');
      }).catch(function (err) { butang.disabled = false; status.textContent = err.message; });
    }

    return el('section', { class: 'kad' }, [el('h2', {}, 'Tukar PIN'),
      el('p', { class: 'nota' }, '6 hingga 32 huruf atau angka, tanpa ruang atau simbol. Huruf besar dan kecil dibezakan.'),
      el('form', { class: 'baris', onsubmit: hantar }, [role, pin, ulang, butang]), status]);
  }

  function skrinTetapan() {
    var statusRehat = el('p', { role: 'status' });
    var statusGuru = el('p', { role: 'status' });
    return [
      amaranKelas(),
      el('section', { class: 'kad' }, [el('h2', {}, 'Waktu rehat')].concat(
        data.semuaRehat.map(function (r) { return borangRekod('rehat', r, statusRehat); }),
        [borangRekod('rehat', {}, statusRehat), statusRehat])),
      kadKelas(),
      el('section', { class: 'kad' }, [el('h2', {}, 'Nama guru')].concat(
        data.semuaGuru.map(function (g) { return borangRekod('guru', g, statusGuru); }),
        [borangRekod('guru', {}, statusGuru), statusGuru])),
      kadPin()
    ];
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
    if (pesan) {
      badan.push(el('p', { class: 'berjaya', role: 'status' }, pesan));
      pesan = '';
    }
    var isi = el('div', { class: 'isi' });
    badan.push(isi);

    app.replaceChildren(
      menu,
      el('div', { class: 'dengan-nav' }, el('main', { class: 'kandungan' }, [
        el('header', { class: 'atas' }, [
          el('span', { class: 'jenama' }, s.role === 'admin' ? 'e-RMT (Admin)' : 'e-RMT'),
          tindakan
        ])
      ].concat(badan))));

    function lukis() {
      var anak;
      if (nama === 'murid') anak = skrinMurid(s.role === 'admin');
      else if (nama === 'kehadiran') anak = skrinKehadiran();
      else if (nama === 'tetapan') anak = skrinTetapan();
      else anak = [el('div', { class: 'kad' }, [
        el('p', {}, 'Skrin ini akan dibina pada ' + info.fasa + '.'),
        el('p', { class: 'nota' }, 'Data diterima: ' + data.murid.filter(function (m) { return m.rmt; }).length + ' murid RMT, ' +
          data.rehat.length + ' waktu rehat, ' + data.guru.length + ' guru.')
      ])];
      isi.replaceChildren.apply(isi, anak.filter(Boolean));
    }

    // Tetapan perlu data penuh admin, bukan data yang dimuat sebagai guru
    if (data && data.role === s.role && nama !== 'kehadiran') lukis();
    else muatData().then(function (ok) { if (ok && isi.isConnected) lukis(); })
      .catch(function (err) { isi.replaceChildren(el('p', { class: 'ralat' }, err.message)); });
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
