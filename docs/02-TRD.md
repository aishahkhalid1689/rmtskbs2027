# TRD: e-RMT SK Batu Sembilan

## 1. Overview
PWA (HTML/CSS/JS) dihos di Cloudflare Workers. Semua data dibaca dan ditulis melalui Google Apps Script Web App ke satu Google Sheet. Telefon menyimpan salinan senarai murid dan barisan rekod yang belum dihantar.

## 2. Technical Goals
- Berfungsi di telefon dan laptop, boleh "Add to Home Screen".
- Boleh menanda kehadiran tanpa internet selepas dibuka sekali semasa online.
- Skala: 100–120 murid, kira-kira 24,000 baris kehadiran setahun.
- Kos hosting: RM0.

## 3. Technology Stack
| Layer | Teknologi | Fungsi | Sebab dipilih |
|-------|-----------|--------|---------------|
| Frontend | HTML, CSS, JavaScript (tanpa build) | Skrin | Ringan, mudah diselenggara |
| Offline | Service worker, IndexedDB | Cache dan barisan rekod | F-08 |
| Baca Excel | SheetJS (fail disimpan dalam projek) | F-03 | Fail dibaca dalam browser |
| Backend | Google Apps Script | API, semakan PIN dan role | Percuma |
| Database | Google Sheets | Data | Data kecil, mudah disemak |
| Auth | PIN bersama + PIN admin, token bertandatangan | F-01, F-02 | Ringkas untuk guru |
| Hosting | Cloudflare Workers (kod di GitHub) | Laman | Percuma, deploy automatik |

## 4. Seni Bina
```mermaid
flowchart LR
  P[Portal HEM] -->|pautan| W[e-RMT di Cloudflare Workers]
  W <--> C[(Simpanan telefon)]
  W -->|HTTPS POST| A[Apps Script API]
  A --> S[(Google Sheets)]
```

## 5. Authentication & Authorization
- PIN disemak di Apps Script sahaja. Hanya hash bergaram disimpan dalam Script Properties.
- PIN betul menghasilkan token bertandatangan (HMAC) yang mengandungi role, versi PIN dan tarikh luput.
- Token guru: 365 hari, disimpan pada telefon. Token admin: 2 jam.
- Menukar PIN menaikkan versi, jadi semua token lama terbatal.
- Selepas 10 cubaan salah, log masuk dikunci 15 minit (CacheService). Kunci ini menyeluruh, bukan per telefon.
- Nama guru yang dipilih hanyalah label rekod, bukan bukti identiti.

## 6. Keselamatan
- Tiada PIN, rahsia atau ID Sheet dalam frontend.
- Web App: "Execute as: Me", "Who has access: Anyone". Setiap tindakan selain log masuk wajib token sah.
- Semua permintaan guna POST (`Content-Type: text/plain` untuk elak preflight CORS); token tidak diletak dalam URL.
- Input divalidasi di server; teks bermula `= + - @` dineutralkan sebelum ditulis ke Sheet.
- PDPA: hanya nama dan kelas disimpan. Status penerima RMT adalah maklumat sensitif. Sheet dikongsi hanya dengan admin.
- Telefon kongsi: butang "Keluar" memadam token dan cache. Rekod belum dihantar diberi amaran dahulu.
- Backup: salinan Sheet setiap bulan.

## 7. Had & Kuota Platform
- Had masa jalan dan kuota Apps Script, had sel Google Sheets dan had percuma Cloudflare Workers: perlu disahkan pada dokumentasi semasa. Jangkaan penggunaan sistem ini kecil.
- Tulisan serentak dikawal dengan `LockService`.

## 8. Integrasi
Pautan daripada Portal HEM sahaja (F-12). Tiada integrasi dengan sistem kehadiran kelas.

## 9. Deployment & Environment
- Kod: repo GitHub. Laman: Cloudflare Workers. API: Apps Script yang terikat pada Sheet.
- Akaun sebaiknya akaun rasmi sekolah atau unit HEM supaya mudah diserahkan.
- URL Web App diletak dalam `config.js`. URL ini bukan rahsia.

## 10. Andaian & Soalan Terbuka
- Sekolah membenarkan Web App dengan akses "Anyone" (perlu disahkan jika guna akaun DELIMa baharu).
