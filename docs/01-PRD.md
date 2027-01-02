# PRD: e-RMT SK Batu Sembilan
Tarikh: 01/01/2027 | Versi: 1.0

## 1. Overview
e-RMT ialah sistem web untuk merekod kehadiran murid Rancangan Makanan Tambahan (RMT) di SK Batu Sembilan. Admin memuat naik senarai murid RMT, guru bertugas RMT menanda murid yang tidak hadir di kantin, dan sistem mengira jumlah hadir harian serta peratus kehadiran bulanan. Sistem dipautkan pada Portal HEM.

## 2. Masalah Semasa
Senarai murid RMT, tandaan kehadiran dan pengiraan peratus perlu diuruskan di satu tempat supaya guru boleh merekod dengan cepat dan laporan dikira secara automatik. (Cara rekod semasa perlu disahkan.)

## 3. Product Goal
- Guru selesai merekod satu waktu rehat dalam masa kurang 1 minit.
- Jumlah hadir harian dipaparkan sebaik sahaja rekod dihantar.
- Peratus kehadiran bulanan tersedia tanpa kiraan manual.
- Rekod tidak hilang apabila internet terputus.

## 4. Pengguna & Role
| ID | Role | Siapa | Apa yang perlu dibuat |
|----|------|-------|----------------------|
| R-01 | Guru bertugas RMT | Guru yang bertugas di kantin | Pilih nama, tanda kehadiran, betulkan rekod, lihat laporan |
| R-02 | Admin | Admin portal | Muat naik senarai, tetapkan waktu rehat, urus nama guru dan PIN |

## 5. Features
| ID | Feature | Penerangan | Role | Keutamaan | Hasil dijangka |
|----|---------|-----------|------|-----------|----------------|
| F-01 | Akses guru | Satu PIN bersama, dimasukkan sekali pada setiap telefon; kemudian pilih nama | R-01 | Wajib | Orang luar tanpa PIN tidak boleh melihat nama murid |
| F-02 | Akses admin | PIN admin berasingan | R-02 | Wajib | Hanya admin boleh ubah tetapan dan senarai |
| F-03 | Muat naik senarai murid | Fail Excel dengan lajur nama dan kelas, ada pratonton sebelum simpan | R-02 | Wajib | Senarai RMT dikemas kini tanpa menaip satu per satu |
| F-04 | Tetapan waktu rehat | Admin cipta waktu rehat dan pilih kelas bagi setiap satu | R-02 | Wajib | Senarai tersusun ikut waktu rehat |
| F-05 | Senarai nama guru | Admin tambah, edit atau nyahaktif nama | R-02 | Wajib | Nama muncul dalam pilihan guru |
| F-06 | Tanda kehadiran | Semua dikira hadir; guru tanda yang tidak hadir, kemudian tekan Hantar | R-01 | Wajib | Rekod harian setiap waktu rehat |
| F-07 | Pembetulan | Guru boleh ubah rekod sehingga 3 hari; admin bila-bila | R-01, R-02 | Wajib | Kesilapan dibetulkan dan direkodkan |
| F-08 | Simpan semasa offline | Rekod disimpan pada telefon dan dihantar apabila internet kembali | R-01 | Wajib | Tiada rekod hilang |
| F-09 | Dashboard harian | Jumlah murid, hadir, tidak hadir dan status setiap waktu rehat | R-01, R-02 | Wajib | Gambaran hari ini sepintas lalu |
| F-10 | Peratus bulanan | Peratus keseluruhan, ikut kelas dan ikut murid | R-01, R-02 | Wajib | Laporan bulanan automatik |
| F-11 | Cetak / PDF | Cetak laporan bulanan melalui browser | R-01, R-02 | Tambahan | Salinan untuk fail |
| F-12 | Pautan Portal HEM | Kad RMT dalam portal membuka e-RMT | R-01, R-02 | Wajib | Guru masuk melalui portal |

| F-14 | Menu RMT | Menu hari ini pada Dashboard dan jadual penuh (Minggu 1, 3, 5 dan Minggu 2, 4) | R-01, R-02 | Tambahan | Guru tahu menu hari itu |
| F-13 | Pilih, tambah dan buang murid | Daripada senarai semua murid sekolah, tandakan murid RMT; tambah atau buang murid | R-01, R-02 | Wajib | Senarai RMT diurus dalam sistem |

## 6. Di Luar Skop
- Rekod agihan makanan (menu harian kini dipaparkan, lihat F-14).
- Catatan mutu makanan, sebab tidak hadir, notifikasi kepada ibu bapa.
- No. MyKid, jantina dan data peribadi lain.
- Akaun ID/password setiap guru.

## 7. Kriteria Penerimaan
- F-01: siap bila PIN salah ditolak oleh server, dan telefon yang sudah disahkan tidak diminta PIN lagi selagi PIN tidak ditukar.
- F-02: siap bila guru tidak boleh menjalankan tindakan admin walaupun mencuba terus.
- F-03: siap bila fail 120 baris dimuat naik dan semua nama muncul; muat naik semula tidak menghasilkan nama berganda.
- F-04: siap bila setiap kelas boleh diberi waktu rehat, dan kelas belum ditetapkan dipaparkan dengan amaran.
- F-05: siap bila nama baharu muncul di skrin pilih nama.
- F-06: siap bila rekod dihantar dan muncul dalam Google Sheet dengan nama guru.
- F-07: siap bila guru boleh ubah rekod 3 hari lepas tetapi ditolak untuk 4 hari lepas.
- F-08: siap bila rekod dibuat dalam mod pesawat dan sampai selepas internet dihidupkan.
- F-09: siap bila jumlah pada dashboard sama dengan Sheet.
- F-10: siap bila peratus sama dengan kiraan manual untuk data ujian.
- F-12: siap bila kad RMT di portal membuka sistem di telefon dan laptop.

## 8. Andaian
- Nama sistem "e-RMT" diambil daripada gambar contoh.
- Peratus murid = hari hadir ÷ hari yang direkodkan untuk murid itu × 100. Hari tanpa rekod (cuti, tidak dihantar) tidak dikira.
- "3 hari" bermaksud 3 hari kalendar selepas tarikh rekod.
- Bilangan waktu rehat tidak ditetapkan; admin boleh tambah seberapa yang perlu.
- Admin mengisi senarai nama guru sendiri.
- Google Sheets, Apps Script dan Cloudflare Workers digunakan.

## 9. Soalan Terbuka
- Apakah waktu rehat sebenar dan kelas bagi setiap satu? (Boleh diisi dalam sistem kemudian.)
- Siapakah pemilik akaun Google yang akan menyimpan data?
- Adakah terdapat format borang kehadiran RMT rasmi yang laporan cetak perlu ikut?

## 10. Changelog
| Tarikh | Perubahan |
|--------|-----------|
| 01/01/2027 | Versi 1.0 |
| 01/01/2027 | F-03 memuat naik semua murid sekolah; F-13 ditambah |
| 01/01/2027 | PIN boleh 6–32 huruf atau angka |
| 01/01/2027 | F-11 meliputi cetak dan muat turun Excel senarai murid RMT |
