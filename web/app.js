/* e-RMT: skrin S-01 hingga S-07 dan navigasi. Rujuk docs/03-AFD.md dan 04-DBD.md. */
(function () {
  'use strict';

  var API_URL = (window.ERMT_CONFIG || {}).API_URL;
  var KUNCI = { guru: 'ermt_token_guru', admin: 'ermt_token_admin', nama: 'ermt_guru' };
  var app = document.getElementById('app');
  var memuat = document.getElementById('memuat');
  var Simpanan = window.Simpanan;
  var pesan = ''; // mesej status selepas simpan
  var pilihan = {}; // id murid -> rmt, belum disimpan
  var paparan = ''; // penapis kelas pada skrin Murid RMT
  var pilihTarikh = ''; // S-03
  var pilihRehat = '';
  var draf = {}; // tarikh_rehat -> {murid_id: status}, belum dihantar
  var data = null; // hasil bootstrap; salinan offline dalam Simpanan

  // Ikon garisan gaya Lucide
  var IKON = {
    dashboard: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
    kehadiran: 'M9 11l3 3L22 4M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11',
    laporan: 'M3 3v18h18M8 17v-5M13 17V8M18 17v-9',
    murid: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75',
    tetapan: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6'
  };

  var SKRIN = {
    dashboard: { tajuk: 'Dashboard' },
    kehadiran: { tajuk: 'Kehadiran' },
    laporan: { tajuk: 'Laporan' },
    murid: { tajuk: 'Murid RMT' },
    tetapan: { tajuk: 'Tetapan', admin: true }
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

  function lencana() {
    return el('img', { src: 'ikon/lencana.png', alt: '', class: 'lambang' });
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
  function api(badan, senyap) {
    if (!API_URL) return Promise.reject(new Error('URL API belum diisi dalam config.js.'));
    if (!senyap) memuat.hidden = false;
    var henti = new AbortController();
    var baca = badan.action === 'bootstrap' || badan.action === 'getHarian';
    var masa = setTimeout(function () { henti.abort(); }, baca ? 12000 : 45000);
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(badan),
      signal: henti.signal
    })
      .then(function (r) { return r.json(); })
      .catch(function () {
        var err = new Error('Tidak dapat hubungi server. Perlu internet.');
        err.offline = true;
        throw err;
      })
      .finally(function () { clearTimeout(masa); if (!senyap) memuat.hidden = true; });
  }

  // Salinan untuk offline: hanya murid RMT disimpan pada telefon
  function simpanData(r) {
    data = r;
    Simpanan.simpan('data', {
      guru: r.guru, rehat: r.rehat, kelas: r.kelas, masa: r.masa,
      murid: r.murid.filter(function (m) { return m.rmt; })
    }).catch(function () {});
  }

  function muatData() {
    var s = sesi();
    if (!s) return Promise.resolve(false);
    return api({ action: 'bootstrap', token: s.token }).then(function (r) {
      if (r.ok) { simpanData(r); return true; }
      if (r.code === 'TOKEN') {
        buang(KUNCI[s.role]);
        pergi(s.role === 'admin' ? 'admin' : 'masuk');
        return false;
      }
      throw new Error(r.message);
    }).catch(function (err) {
      if (!err.offline) throw err;
      return Simpanan.ambil('data').then(function (c) {
        if (!c) throw err;
        data = Object.assign({ role: s.role, offline: true }, c);
        return true;
      });
    });
  }

  function pergi(nama) {
    if (location.hash === '#' + nama) papar();
    else location.hash = nama;
  }

  function keluar() {
    Simpanan.kunci('q:').catch(function () { return []; }).then(function (antrian) {
      if (antrian.length && !window.confirm('Ada ' + antrian.length +
        ' rekod belum dihantar. Keluar akan memadamnya. Teruskan?')) return;
      Object.keys(KUNCI).forEach(function (k) { buang(KUNCI[k]); });
      data = null;
      pilihan = {};
      paparan = '';
      pilihTarikh = pilihRehat = '';
      draf = {};
      return Simpanan.kosongkan().catch(function () {}).then(function () { pergi('masuk'); });
    });
  }

  /* ---------- Barisan rekod (F-08) ---------- */

  var giliranHantar = Promise.resolve();

  // Hantar satu demi satu supaya rekod yang sama tidak dihantar serentak
  function kirim(kunci) {
    var hasil = giliranHantar.then(function () { return kirimSatu(kunci); });
    giliranHantar = hasil.catch(function () {});
    return hasil;
  }

  function kirimSatu(kunci) {
    return Simpanan.ambil('q:' + kunci).then(function (item) {
      if (!item) return 'ok';
      if (item.konflik) return 'konflik';
      var s = sesi();
      if (!s) return 'token';
      return api({
        action: 'submitSesi', token: s.token, tarikh: item.tarikh, rehat_id: item.rehat_id,
        guru_id: item.guru_id, versi: item.versi, request_id: item.request_id,
        rekod: item.rekod.map(function (m) { return { murid_id: m.murid_id, status: m.status }; })
      }, true).then(function (r) {
        if (!r.ok && r.code === 'TOKEN') { buang(KUNCI[s.role]); return 'token'; }
        if (!r.ok && r.code === 'SERVER') return 'offline'; // ralat sementara: cuba lagi nanti
        // Rekod mungkin diubah semasa dihantar
        return Simpanan.ambil('q:' + kunci).then(function (kini) {
          if (!kini) return 'ok';
          var sama = kini.request_id === item.request_id;
          if (r.ok) {
            kini.versi = r.versi;
            return (sama ? Simpanan.padam('q:' + kunci) : Simpanan.simpan('q:' + kunci, kini))
              .then(function () { return kemasHarian(item, r.versi); })
              .then(function () { return 'ok'; });
          }
          if (r.code === 'KONFLIK') kini.konflik = r.sesi;
          else kini.ralat = r.message;
          return Simpanan.simpan('q:' + kunci, kini)
            .then(function () { return r.code === 'KONFLIK' ? 'konflik' : 'ralat'; });
        });
      }, function (err) {
        if (err.offline) return 'offline';
        throw err;
      });
    });
  }

  // Salinan harian dikemas kini supaya paparan offline betul
  function kemasHarian(item, versi) {
    var k = 'harian:' + item.tarikh;
    return Simpanan.ambil(k).then(function (semua) {
      semua = (semua || []).filter(function (x) { return x.rehat_id !== item.rehat_id; });
      semua.push({ rehat_id: item.rehat_id, versi: versi, oleh_id: item.guru_id || 'ADMIN',
        oleh: item.guru_nama || 'Admin', masa: '', rekod: item.rekod });
      return Simpanan.simpan(k, semua);
    });
  }

  // Dipanggil apabila aplikasi dibuka, internet kembali, dan setiap minit
  function hantarSemua() {
    return Simpanan.senarai('q:').then(function (antrian) {
      var boleh = antrian.filter(function (i) { return !i.konflik && !i.ralat; });
      if (!boleh.length || !sesi()) return;
      return boleh.reduce(function (p, item) {
        return p.then(function (keputusan) {
          return kirim(item.kunci).then(function (r) { return keputusan.concat(r); });
        });
      }, Promise.resolve([])).then(function (keputusan) {
        kemasLencana();
        if (keputusan.indexOf('token') >= 0 && !sesi()) { pergi('masuk'); return; }
        var berubah = keputusan.some(function (r) { return r !== 'offline' && r !== 'token'; });
        if (berubah && (location.hash === '#kehadiran' || location.hash === '#dashboard')) papar();
      });
    }).catch(function () {});
  }

  function kemasLencana() {
    return Simpanan.kunci('q:').then(function (k) {
      var lencana = document.getElementById('lencana');
      if (!lencana) return;
      lencana.hidden = !k.length;
      lencana.textContent = k.length + ' belum dihantar';
    }).catch(function () {});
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
          hantarSemua(); // rekod yang tertunggak semasa token tamat
        })
        .catch(function (err) { mesej.textContent = err.message; })
        .finally(function () { butang.disabled = false; });
    }

    var lain = role === 'admin'
      ? el('button', { type: 'button', class: 'sekunder', onclick: function () { pergi(sesi() ? 'dashboard' : 'masuk'); } }, 'Kembali')
      : el('button', { type: 'button', class: 'sekunder', onclick: function () { pergi('admin'); } }, 'Log masuk admin');

    app.replaceChildren(el('main', { class: 'masuk' },
      el('form', { class: 'kad', onsubmit: hantar }, [
        el('img', { src: 'ikon/logo.webp', width: '640', height: '739',
          class: role === 'admin' ? 'logo kecil' : 'logo', alt: 'Sistem RMT, SK Batu 9 Cheras' }),
        el('h1', { class: role === 'admin' ? '' : 'sembunyi' }, role === 'admin' ? 'PIN Admin' : 'e-RMT'),
        el('p', { class: 'nota' }, role === 'admin' ? 'Untuk admin sahaja.' : 'Masukkan PIN guru.'),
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
      simpanData(r);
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

  /* ---------- S-02 Dashboard ---------- */

  function kadStatistik(kelas, label, angka) {
    return el('div', { class: 'statistik ' + kelas }, [el('span', {}, label), el('strong', {}, String(angka))]);
  }

  /* ---------- Menu RMT (Sumber: MENU RMT 2027) ---------- */

  var HARI = ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat'];
  var MENU = {
    ganjil: [['Nasi Ayam', 'Buah Betik'], ['Roti Canai + Kuah Dhal', 'Buah Tembikai'],
      ['Nasi Paprik', 'Buah Pisang'], ['Nasi Putih + Kari Ayam', 'Buah Betik'], ['Nasi Lemak', 'Buah Pisang']],
    genap: [['Nasi Lemak', 'Buah Pisang'], ['Soto Ayam', 'Buah Oren'], ['Nasi Putih + Kari Ayam', 'Buah Betik'],
      ['Makaroni Goreng', 'Buah Pisang'], ['Nasi Goreng Kampung', 'Buah Tembikai']]
  };

  // Minggu dalam bulan (Isnin hingga Ahad). 1-3 Jan 2027 = Minggu 1, 4-8 Jan = Minggu 2.
  // Jika 1 hari bulan jatuh pada Sabtu atau Ahad, hujung minggu itu tidak dikira.
  function mingguMenu(tarikh) {
    var hariBulan = Number(tarikh.slice(8, 10));
    var mula = (new Date(tarikh.slice(0, 8) + '01T00:00:00Z').getUTCDay() + 6) % 7; // Isnin = 0
    return Math.floor((hariBulan - 1 + mula) / 7) + (mula >= 5 ? 0 : 1);
  }

  function kadMenu() {
    var t = hariIni();
    var hari = (new Date(t + 'T00:00:00Z').getUTCDay() + 6) % 7;
    var minggu = mingguMenu(t);
    var menu = hari < 5 ? MENU[minggu % 2 ? 'ganjil' : 'genap'][hari] : null;
    var penuh = [['Minggu 1, 3 dan 5', MENU.ganjil], ['Minggu 2 dan 4', MENU.genap]].map(function (g) {
      return el('div', {}, [el('h3', {}, g[0]), jadual(['Hari', 'Menu utama', 'Buah'], g[1].map(function (m, i) {
        return [HARI[i], m[0], m[1]];
      }))]);
    });
    return el('section', { class: 'kad menu' }, [
      el('h2', {}, 'Menu hari ini'),
      menu ? el('p', { class: 'menu-utama' }, menu[0] + ' + ' + menu[1]) : el('p', {}, 'Tiada menu hari ini'),
      menu ? el('p', { class: 'nota' }, HARI[hari] + ', Minggu ' + minggu) : null,
      el('details', {}, [el('summary', {}, 'Lihat semua menu')].concat(penuh))
    ]);
  }

  function skrinDashboard() {
    var isi = el('div', { class: 'isi' }, el('p', { class: 'nota' }, 'Sedang memuatkan'));
    var t = hariIni();

    function muat() {
      var lapuk = '';
      tindakan('getHarian', { tarikh: t }).then(function (r) {
        Simpanan.simpan('harian:' + t, r.sesi).catch(function () {});
        Simpanan.simpan('masa:' + t, new Date().toLocaleTimeString('ms-MY', { hour: '2-digit', minute: '2-digit' }))
          .catch(function () {});
        return r.sesi;
      }, function (err) {
        if (!err.offline) throw err;
        return Promise.all([Simpanan.ambil('harian:' + t), Simpanan.ambil('masa:' + t)]).then(function (c) {
          lapuk = 'Offline: ' + (c[1] ? 'data dikemas kini pada ' + c[1] + '.' : 'rekod hari ini belum dapat disemak.');
          return c[0] || [];
        });
      }).then(function (semuaSesi) {
        return Simpanan.senarai('q:').then(function (antrian) { lukis(semuaSesi, antrian, lapuk); });
      }).catch(function (err) {
        isi.replaceChildren(el('p', { class: 'ralat', role: 'alert' }, err.message),
          el('button', { onclick: muat }, 'Cuba lagi'));
      });
    }

    function lukis(semuaSesi, antrian, lapuk) {
      var hadir = 0, direkod = 0;
      var baris = data.rehat.map(function (r) {
        var rekodSesi = semuaSesi.filter(function (x) { return x.rehat_id === r.id; })[0];
        var tertunggak = antrian.filter(function (x) { return x.kunci === t + '_' + r.id; })[0];
        var teks = 'Belum direkod', kelas = 'lencana';
        if (rekodSesi) {
          var n = rekodSesi.rekod.filter(function (m) { return m.status === 'HADIR'; }).length;
          hadir += n;
          direkod++;
          teks = n + '/' + rekodSesi.rekod.length + ' hadir';
          kelas = 'lencana siap';
        }
        if (tertunggak) { teks = 'Belum dihantar'; kelas = 'lencana'; }
        return el('a', { class: 'status-rehat', href: '#kehadiran', onclick: function () {
          pilihTarikh = t;
          pilihRehat = r.id;
        } }, [el('span', {}, r.nama + (r.masa ? ' (' + r.masa + ')' : '')), el('span', { class: kelas }, teks)]);
      });

      var anak = [
        lapuk ? el('p', { class: 'amaran' }, lapuk) : null,
        el('div', { class: 'tiga-kad' }, [
          kadStatistik('mint', 'Murid berdaftar', data.murid.filter(function (m) { return m.rmt; }).length),
          kadStatistik('pic', 'Hadir hari ini', hadir),
          kadStatistik('kuning', 'Sesi direkodkan', direkod + '/' + data.rehat.length)
        ]),
        el('section', { class: 'kad' }, [el('h2', {}, 'Waktu rehat')].concat(
          baris.length ? baris : [el('p', {}, 'Tiada waktu rehat.')],
          direkod ? [] : [el('p', { class: 'nota' }, 'Belum ada rekod hari ini')])),
        el('button', { onclick: function () { pilihTarikh = ''; pergi('kehadiran'); } }, 'Tanda kehadiran')
      ];
      isi.replaceChildren.apply(isi, anak.filter(Boolean));
    }

    muat();
    return [kadMenu(), isi];
  }

  /* ---------- S-04 Laporan ---------- */

  function peratus(o) {
    return o.jumlah ? (Math.round(o.hadir * 1000 / o.jumlah) / 10).toFixed(1) + '%' : 'Tiada data';
  }

  function jadual(tajuk, baris) {
    var sel = function (jenis, nilai) {
      return el('tr', {}, nilai.map(function (x, i) {
        return el(jenis, /^(Hadir|Tidak hadir|Peratus)$/.test(tajuk[i]) ? { class: 'angka' } : {}, String(x));
      }));
    };
    return el('table', {}, [
      el('thead', {}, sel('th', tajuk)),
      el('tbody', {}, baris.map(function (b) { return sel('td', b); }))
    ]);
  }

  function namaTempoh(jenis, nilai) {
    var pilihanFormat = jenis === 'harian'
      ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }
      : { month: 'long', year: 'numeric', timeZone: 'UTC' };
    return new Intl.DateTimeFormat('ms-MY', pilihanFormat)
      .format(new Date(nilai + (jenis === 'harian' ? '' : '-01') + 'T00:00:00Z'));
  }

  function laporanHarian(semuaSesi) {
    var hadir = 0, tiada = 0;
    var baris = data.rehat.concat(semuaSesi.filter(function (x) {
      // waktu rehat yang sudah dinyahaktifkan tetapi ada rekod
      return !data.rehat.some(function (r) { return r.id === x.rehat_id; });
    }).map(function (x) { return { id: x.rehat_id, nama: 'Rehat lama' }; })).map(function (r) {
      var rekodSesi = semuaSesi.filter(function (x) { return x.rehat_id === r.id; })[0];
      if (!rekodSesi) return [r.nama, '-', '-', 'Belum direkod'];
      var h = rekodSesi.rekod.filter(function (m) { return m.status === 'HADIR'; }).length;
      var x = rekodSesi.rekod.length - h;
      hadir += h;
      tiada += x;
      return [r.nama, h, x, peratus({ hadir: h, jumlah: h + x })];
    });
    baris.push(['Jumlah', hadir, tiada, peratus({ hadir: hadir, jumlah: hadir + tiada })]);
    return [el('section', { class: 'kad' }, jadual(['Waktu rehat', 'Hadir', 'Tidak hadir', 'Peratus'], baris))];
  }

  function laporanBulanan(r) {
    var ikut = function (x, y) { return banding(x.kelas, y.kelas) || banding(x.nama || '', y.nama || ''); };
    var murid = r.murid.slice().sort(ikut);
    var bekas = el('div', {});
    var cari = el('input', { type: 'search', class: 'tak-cetak', placeholder: 'Cari nama atau kelas', 'aria-label': 'Cari dalam laporan' });
    function lukis() {
      var q = cari.value.trim().toUpperCase();
      bekas.replaceChildren(jadual(['Nama', 'Kelas', 'Hadir', 'Peratus'],
        murid.filter(function (m) { return (m.nama + ' ' + m.kelas).indexOf(q) >= 0; })
          .map(function (m) { return [m.nama, m.kelas, m.hadir + '/' + m.jumlah, peratus(m)]; })));
    }
    cari.addEventListener('input', lukis);
    lukis();
    return [
      el('div', { class: 'statistik mint' }, [
        el('span', {}, 'Peratus kehadiran (' + r.hari + ' hari direkodkan)'),
        el('strong', {}, peratus(r.keseluruhan))
      ]),
      el('section', { class: 'kad' }, [el('h2', {}, 'Ikut kelas'),
        jadual(['Kelas', 'Hadir', 'Peratus'], r.kelas.slice().sort(ikut).map(function (k) {
          return [k.kelas, k.hadir + '/' + k.jumlah, peratus(k)];
        }))]),
      el('section', { class: 'kad' }, [el('h2', {}, 'Ikut murid'), cari, bekas])
    ];
  }

  function skrinLaporan() {
    var jenis = el('select', { 'aria-label': 'Jenis laporan' }, [
      el('option', { value: 'harian' }, 'Harian'), el('option', { value: 'bulanan' }, 'Bulanan')]);
    var tarikh = el('input', { type: 'date', max: hariIni(), 'aria-label': 'Tarikh laporan' });
    tarikh.value = hariIni();
    var bulan = el('input', { type: 'month', max: hariIni().slice(0, 7), placeholder: 'YYYY-MM', 'aria-label': 'Bulan laporan' });
    bulan.value = hariIni().slice(0, 7);
    var cetak = el('button', { class: 'sekunder', onclick: function () { window.print(); } }, 'Cetak / PDF');
    var isi = el('div', { class: 'isi' });
    var giliran = 0;

    function muat() {
      var harian = jenis.value === 'harian';
      tarikh.hidden = !harian;
      bulan.hidden = harian;
      var nilai = harian ? tarikh.value : bulan.value;
      var no = ++giliran;
      cetak.disabled = true;
      if (!nilai) { isi.replaceChildren(); return; }
      isi.replaceChildren(el('p', { class: 'nota' }, 'Sedang memuatkan'));
      tindakan(harian ? 'getHarian' : 'getBulanan', harian ? { tarikh: nilai } : { bulan: nilai }).then(function (r) {
        if (no !== giliran) return;
        if (harian ? !r.sesi.length : !r.keseluruhan.jumlah) {
          isi.replaceChildren(el('div', { class: 'kad' }, 'Tiada rekod untuk tempoh ini'));
          return;
        }
        var kepala = el('div', { class: 'cetak-sahaja' }, [
          lencana(),
          el('h2', {}, 'SK Batu Sembilan: Kehadiran Rancangan Makanan Tambahan (RMT)'),
          el('p', {}, 'Laporan ' + jenis.value + ', ' + namaTempoh(jenis.value, nilai))
        ]);
        isi.replaceChildren.apply(isi, [kepala].concat(harian ? laporanHarian(r.sesi) : laporanBulanan(r)));
        cetak.disabled = false;
      }).catch(function (err) {
        if (no !== giliran) return;
        isi.replaceChildren(el('p', { class: 'ralat', role: 'alert' },
          err.offline ? 'Offline: laporan memerlukan internet.' : err.message),
          el('button', { onclick: muat }, 'Cuba lagi'));
      });
    }

    [jenis, tarikh, bulan].forEach(function (x) { x.addEventListener('change', muat); });
    muat();
    return [el('div', { class: 'baris tak-cetak' }, [jenis, tarikh, bulan, cetak]), isi];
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
      var offline = false, pasti = true;
      tindakan('getHarian', { tarikh: t }).then(function (hasil) {
        Simpanan.simpan('harian:' + t, hasil.sesi).catch(function () {});
        return hasil.sesi;
      }, function (err) {
        if (!err.offline) throw err;
        offline = true;
        return Simpanan.ambil('harian:' + t).then(function (c) { pasti = !!c; return c || []; });
      }).then(function (semuaSesi) {
        return Simpanan.senarai('q:').then(function (antrian) {
          if (no !== giliran || !isi.isConnected) return;
          var kunci = t + '_' + r;
          lukisSesi(isi, t, r, semuaSesi, muat, null,
            antrian.filter(function (i) { return i.kunci === kunci; })[0]);
          var nota = [];
          if (offline) {
            nota.push(el('p', { class: 'amaran' }, 'Offline: rekod disimpan pada telefon dan dihantar kemudian.' +
              (pasti ? '' : ' Tidak dapat semak sama ada sesi ini sudah direkodkan.')));
          }
          var lain = antrian.filter(function (i) { return i.kunci !== kunci; });
          if (lain.length) nota.push(kadAntrian(lain, tarikh, rehat, muat));
          isi.prepend.apply(isi, nota);
        });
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

  function kadAntrian(antrian, tarikh, rehat, muat) {
    return el('section', { class: 'kad' }, [el('h3', {}, 'Belum dihantar')].concat(antrian.map(function (i) {
      var r = data.rehat.filter(function (x) { return x.id === i.rehat_id; })[0];
      var keadaan = i.konflik ? 'bertembung' : i.ralat ? 'ralat' : 'menunggu internet';
      return el('div', { class: 'baris' }, [
        el('span', {}, i.tarikh + ', ' + (r ? r.nama : i.rehat_id) + ': ' + keadaan),
        el('button', { class: 'sekunder', onclick: function () {
          tarikh.value = i.tarikh;
          rehat.value = i.rehat_id;
          muat();
        } }, 'Buka')
      ]);
    })));
  }

  // Butang untuk rekod yang belum dihantar bagi sesi yang sedang dipaparkan
  function panelAntrian(item, muatSemula) {
    var kunci = 'q:' + item.kunci;
    function cuba(ubah) {
      ubah();
      item.ralat = '';
      Simpanan.simpan(kunci, item).then(function () { return kirim(item.kunci); }).then(selepasKirim);
    }
    function buangItem() {
      if (!window.confirm('Buang tandaan anda yang belum dihantar?')) return;
      Simpanan.padam(kunci).then(function () { delete draf[item.kunci]; kemasLencana(); muatSemula(); });
    }
    if (item.konflik) {
      var k = item.konflik;
      return el('div', { class: 'amaran', role: 'alert' }, [
        el('p', {}, 'Sesi ini sudah direkodkan oleh ' + k.oleh + (k.masa ? ' pada ' + k.masa : '') +
          '. Tandaan anda belum dihantar.'),
        el('div', { class: 'baris' }, [
          el('button', { class: 'sekunder', onclick: buangItem }, 'Guna rekod mereka'),
          el('button', { onclick: function () {
            cuba(function () { item.versi = k.versi; item.konflik = null; });
          } }, 'Ganti')
        ])
      ]);
    }
    return el('div', { class: 'amaran', role: 'alert' }, [
      el('p', {}, item.ralat || 'Disimpan pada telefon, belum dihantar.'),
      el('div', { class: 'baris' }, [
        el('button', { onclick: function () {
          cuba(function () {
            var guru = ambil(KUNCI.nama);
            if (guru) { item.guru_id = guru.id; item.guru_nama = guru.nama; }
          });
        } }, 'Cuba lagi'),
        el('button', { class: 'sekunder', onclick: buangItem }, 'Buang')
      ])
    ]);
  }

  function selepasKirim(keputusan, ringkasan) {
    if (keputusan === 'token') { pergi('masuk'); return; }
    if (keputusan === 'ok') pesan = 'Rekod disimpan' + (ringkasan ? ': ' + ringkasan : '') + '.';
    if (keputusan === 'offline') pesan = 'Disimpan pada telefon, akan dihantar.';
    papar();
  }

  function lukisSesi(isi, tarikh, rehatId, semuaSesi, muatSemula, mod, item) {
    var s = sesi();
    var guru = ambil(KUNCI.nama);
    var kunci = tarikh + '_' + rehatId;
    var rekodSesi = semuaSesi.filter(function (x) { return x.rehat_id === rehatId; })[0];
    var kini = hariIni();
    var lewat = s.role !== 'admin' && bezaHari(tarikh, kini) > 3;
    var olehLain = rekodSesi && s.role !== 'admin' && guru && rekodSesi.oleh_id !== guru.id;
    if (!mod) mod = lewat ? 'baca' : olehLain && !item ? 'tanya' : 'ubah';

    // Senarai: rekod sedia ada, ditambah murid RMT semasa (rekod baharu atau hari ini)
    var rehatKelas = {};
    data.kelas.forEach(function (k) { rehatKelas[k.kelas] = k.rehat_id; });
    var sudah = {};
    semuaSesi.forEach(function (x) { x.rekod.forEach(function (m) { sudah[m.murid_id] = true; }); });
    // Tandaan yang belum dihantar didahulukan
    var senarai = item ? item.rekod.slice() : rekodSesi ? rekodSesi.rekod.slice() : [];
    if (!item && (!rekodSesi || tarikh === kini)) {
      data.murid.forEach(function (m) {
        if (m.rmt && rehatKelas[m.kelas] === rehatId && !sudah[m.id]) {
          senarai.push({ murid_id: m.id, nama: m.nama, kelas: m.kelas, status: 'HADIR' });
        }
      });
    }
    senarai.sort(function (x, y) { return banding(x.kelas, y.kelas) || banding(x.nama, y.nama); });

    var atas = [];
    if (item) atas.push(panelAntrian(item, muatSemula));
    else if (rekodSesi) {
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
    var hantarButang = el('button', {}, rekodSesi || item ? 'Kemas kini' : 'Hantar');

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
        lukis();
        kira.textContent = jumlah();
      });
      lukis();
      kad.append(butang);
    });
    kira.textContent = jumlah();

    // Simpan pada telefon dahulu, kemudian hantar
    hantarButang.addEventListener('click', function () {
      if (!window.confirm(jumlah() + '. Hantar rekod?')) return;
      hantarButang.disabled = true;
      status.className = 'nota';
      status.textContent = 'Sedang menghantar';
      var ringkasan = jumlah();
      var baharu = {
        kunci: kunci, tarikh: tarikh, rehat_id: rehatId,
        guru_id: guru ? guru.id : '', guru_nama: guru ? guru.nama : '',
        versi: item ? item.versi : rekodSesi ? rekodSesi.versi : 0,
        request_id: idRawak(),
        konflik: item ? item.konflik : null, ralat: '',
        rekod: senarai.map(function (m) {
          return { murid_id: m.murid_id, nama: m.nama, kelas: m.kelas, status: statusMurid(m) };
        })
      };
      Simpanan.simpan('q:' + kunci, baharu).then(function () {
        delete draf[kunci];
        return kirim(kunci);
      }).then(function (keputusan) {
        selepasKirim(keputusan, ringkasan);
      }).catch(function () {
        hantarButang.disabled = false;
        status.className = 'ralat';
        status.textContent = 'Tidak dapat simpan pada telefon ini.';
      });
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

    if (!data.murid.some(function (m) { return m.rmt; })) return badan;
    // Semasa cetak, hanya senarai RMT yang keluar
    badan = badan.filter(Boolean);
    badan.forEach(function (x) { x.classList.add('tak-cetak'); });
    var status = el('span', { class: 'ralat', role: 'alert' });
    var sahTeruskan = function () {
      return !Object.keys(pilihan).length || window.confirm(
        'Ada pilihan belum disimpan. Senarai dikeluarkan tanpa perubahan itu. Teruskan?');
    };
    var excel = el('button', { onclick: function () {
      if (!sahTeruskan()) return;
      status.textContent = '';
      muatPustakaExcel().then(muatTurunExcel).catch(function (err) { status.textContent = err.message; });
    } }, 'Muat turun Excel');
    var cetak = el('button', { class: 'sekunder', onclick: function () {
      if (sahTeruskan()) window.print();
    } }, 'Cetak / PDF');
    return [el('div', { class: 'baris tak-cetak' }, [excel, cetak, status]), senaraiCetak()].concat(badan);
  }

  // Murid RMT yang sudah disimpan, ikut waktu rehat, kemudian kelas dan nama
  function rmtIkutRehat() {
    var rehatKelas = {};
    data.kelas.forEach(function (k) { rehatKelas[k.kelas] = k.rehat_id; });
    var rmt = data.murid.filter(function (m) { return m.rmt; })
      .sort(function (x, y) { return banding(x.kelas, y.kelas) || banding(x.nama, y.nama); });
    return data.rehat.concat([{ id: '', nama: 'Belum ditetapkan' }]).map(function (r) {
      return { rehat: r, murid: rmt.filter(function (m) { return (rehatKelas[m.kelas] || '') === r.id; }) };
    }).filter(function (k) { return k.murid.length; });
  }

  function muatTurunExcel() {
    var baris = [['BIL', 'NAMA', 'KELAS', 'WAKTU REHAT']];
    rmtIkutRehat().forEach(function (k) {
      k.murid.forEach(function (m) { baris.push([baris.length, m.nama, m.kelas, k.rehat.nama]); });
    });
    var helaian = window.XLSX.utils.aoa_to_sheet(baris);
    helaian['!cols'] = [{ wch: 5 }, { wch: 45 }, { wch: 16 }, { wch: 16 }];
    var buku = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(buku, helaian, 'Murid RMT');
    window.XLSX.writeFile(buku, 'Murid-RMT-' + hariIni() + '.xlsx');
  }

  function senaraiCetak() {
    var kumpulan = rmtIkutRehat();
    var jumlah = kumpulan.reduce(function (n, k) { return n + k.murid.length; }, 0);
    var bahagian = kumpulan.map(function (k) {
      var r = k.rehat;
      return el('section', {}, [
        el('h3', {}, r.nama + (r.masa ? ' (' + r.masa + ')' : '') + ': ' + k.murid.length + ' murid'),
        jadual(['Bil', 'Nama', 'Kelas'], k.murid.map(function (m, i) { return [i + 1, m.nama, m.kelas]; }))
      ]);
    });
    return el('div', { class: 'cetak-sahaja' }, [
      lencana(),
      el('h2', {}, 'SK Batu Sembilan: Senarai Murid Rancangan Makanan Tambahan (RMT)'),
      el('p', {}, 'Jumlah: ' + jumlah + ' murid. Tarikh cetak: ' + namaTempoh('harian', hariIni()))
    ].concat(bahagian));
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
      el('a', { id: 'lencana', class: 'lencana', href: '#kehadiran', hidden: '' }),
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
          el('span', { class: 'jenama' }, [lencana(), s.role === 'admin' ? 'e-RMT (Admin)' : 'e-RMT']),
          tindakan
        ])
      ].concat(badan))));
    kemasLencana();

    function lukis() {
      var anak;
      if (data.offline && (nama === 'murid' || nama === 'tetapan')) {
        anak = [el('p', { class: 'amaran' }, 'Offline: skrin ini memerlukan internet.')];
      }
      else if (nama === 'murid') anak = skrinMurid(s.role === 'admin');
      else if (nama === 'kehadiran') anak = skrinKehadiran();
      else if (nama === 'tetapan') anak = skrinTetapan();
      else if (nama === 'laporan') anak = skrinLaporan();
      else anak = skrinDashboard();
      isi.replaceChildren.apply(isi, anak.filter(Boolean));
    }

    // Tetapan perlu data penuh admin, bukan data yang dimuat sebagai guru
    if (data && data.role === s.role && !data.offline && nama !== 'kehadiran' && nama !== 'dashboard') lukis();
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
  window.addEventListener('online', hantarSemua);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') hantarSemua();
  });
  setInterval(hantarSemua, 60000);
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  papar();
  hantarSemua();
})();
