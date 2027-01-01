# IPD: e-RMT SK Batu Sembilan

## 1. Overview
Bina berfasa: data dan akses dahulu, kemudian tetapan, kehadiran, offline, laporan dan deploy. Uji setiap fasa sebelum sambung.

## 2. Goals
Sistem live di Cloudflare Workers, dipautkan pada Portal HEM, diuji di telefon kantin dan diguna oleh guru bertugas RMT.

## 3. Prasyarat
- Akaun Google, GitHub dan Cloudflare Workers (disediakan oleh sekolah atau pemilik projek)
- Fail Excel murid RMT (NAMA, KELAS)
- Senarai nama guru bertugas
- Waktu rehat dan kelas bagi setiap satu

## 4. Fasa Pelaksanaan
| Fasa | Kerja | Feature | Hasil diuji | Anggaran |
|------|-------|---------|-------------|----------|
| 0 | Sheet, `setupSystem()`, repo | - | Tab, seed dan PIN wujud | 1 jam |
| 1 | API, akses, rangka skrin | F-01, F-02 | Log masuk ikut role | 2–3 jam |
| 2 | Muat naik dan tetapan | F-03, F-04, F-05 | 120 murid tersusun ikut rehat | 2–3 jam |
| 3 | Kehadiran dan pembetulan | F-06, F-07 | Rekod masuk Sheet | 2–3 jam |
| 4 | Offline / PWA | F-08 | Rekod mod pesawat sampai | 2 jam |
| 5 | Dashboard, laporan, cetak | F-09, F-10, F-11 | Angka sama dengan kiraan manual | 2–3 jam |
| 6 | Ujian, deploy, pautan portal | F-12, semua | Sistem live | 2 jam |

Anggaran masa ialah masa kerja kasar, termasuk ujian.

## 5. Senarai Task Terperinci
**Fasa 0**
- [ ] 0.1 Cipta Google Sheet, buka Apps Script, tulis `setupSystem()` (BSD 6)
- [ ] 0.2 Jalankan, catat dua PIN, cipta repo GitHub

**Fasa 1**
- [ ] 1.1 API `doPost`, hash PIN, token, had cubaan (F-01, F-02; TRD 5)
- [ ] 1.2 Deploy Web App dan isi `config.js`
- [ ] 1.3 S-01, S-07 dan navigasi mengikut DBD

**Fasa 2**
- [ ] 2.1 S-06: rehat, pilihan kelas, nama guru, tukar PIN (F-04, F-05, F-02)
- [ ] 2.2 S-05: baca Excel, pratonton, `uploadMurid` (F-03)

**Fasa 3**
- [ ] 3.1 S-03: senarai ikut rehat dan kelas, tanda tidak hadir, Hantar (F-06)
- [ ] 3.2 `submitSesi`: had 3 hari, konflik, request_id (F-07)

**Fasa 4**
- [ ] 4.1 Manifest, service worker, cache `bootstrap` (F-08)
- [ ] 4.2 Barisan IndexedDB; hantar semula bila online dan bila aplikasi dibuka; urus konflik (F-08)

**Fasa 5**
- [ ] 5.1 S-02: tiga kad dan status waktu rehat (F-09)
- [ ] 5.2 S-04: harian dan bulanan (F-09, F-10)
- [ ] 5.3 Gaya cetak (F-11)

**Fasa 6**
- [ ] 6.1 Jalankan pelan testing
- [ ] 6.2 Deploy ke Cloudflare Workers
- [ ] 6.3 Tukar pautan kad RMT di Portal HEM kepada URL e-RMT (F-12)

## 6. Pelan Testing
| Ujian | Cara | Lulus bila |
|-------|------|-----------|
| PIN salah | Cuba 11 kali | Ditolak dan dikunci sementara |
| Akses admin | Panggil `uploadMurid` dengan token guru | Ditolak server |
| Muat naik semula | Fail sama dua kali | Tiada pendua |
| Had pembetulan | Ubah rekod 3 dan 4 hari lepas | 3 diterima, 4 ditolak |
| Offline | Mod pesawat, hantar, sambung semula | Satu rekod sahaja sampai |
| Dua guru | Hantar sesi sama dari dua telefon | Amaran, tiada timpa senyap |
| Peratus | 10 murid, 5 hari, 5 kali tidak hadir | 90.0% |
| PIN ditukar | Buka telefon lama | Diminta PIN baharu, barisan kekal |
| Mobile | Telefon sebenar | Tiada tatal mendatar, butang mudah ditekan |

## 7. Deployment
1. Di Apps Script: Deploy > New deployment > Web app. Execute as: Me. Access: Anyone.
2. Salin URL Web App ke dalam `config.js`.
3. Muat naik kod ke GitHub.
4. Di Cloudflare Workers: Workers & Pages > Create application > Import a repository > pilih repo > Deploy.
5. Buka URL di telefon, masuk dengan PIN, pilih "Add to Home Screen".
6. Selepas mengubah kod Apps Script: Manage deployments > Edit > New version.

## 8. Milestone
| Milestone | Tarikh sasaran | Pemilik | Status |
|-----------|----------------|---------|--------|
| Akses dan senarai siap (Fasa 0–2) | Akan ditetapkan | Pemilik projek | Belum mula |
| Kehadiran dan offline siap (Fasa 3–4) | Akan ditetapkan | Pemilik projek | Belum mula |
| Live di Portal HEM (Fasa 5–6) | Akan ditetapkan | Pemilik projek | Belum mula |

## 9. Serahan & Revisi
Pautan sistem, akses Sheet dan repo, dua PIN, dan panduan ringkas satu halaman. Latihan ringkas kepada guru bertugas. Perkara dalam PRD 6 ialah tambahan masa depan.

## 10. Risiko
| Risiko | Cara kurangkan |
|--------|----------------|
| PIN bersama tersebar | Admin tukar PIN; semua token lama terbatal |
| Rekod tertinggal pada telefon | Lencana "belum dihantar" dan amaran sebelum Keluar |
| Browser memadam simpanan | Hantar secepat mungkin; buka aplikasi setiap hari bertugas |
| Kelas tiada waktu rehat | Amaran selepas muat naik |
| Nama ditaip berbeza antara fail | Pratonton muat naik menunjukkan perubahan |

## Arahan untuk AI coding tool
> Baca 01-PRD.md hingga 06-IPD.md. Bina sistem mengikut IPD, mulakan dengan Fasa 0. Selepas setiap fasa, berhenti, ringkaskan apa yang siap dan cara untuk test, dan tunggu saya sahkan sebelum sambung. Jangan ubah skop atau skema tanpa tanya.
