# BSD: e-RMT SK Batu Sembilan

## 1. Overview
Satu Google Sheet dengan Apps Script terikat padanya. Semua akses data melalui API.

## 2. Data Model
```mermaid
erDiagram
  Rehat ||--o{ Kelas : mengandungi
  Kelas ||--o{ Murid : mempunyai
  Rehat ||--o{ Sesi : direkod
  Guru ||--o{ Sesi : menghantar
  Sesi ||--o{ Kehadiran : mengandungi
  Murid ||--o{ Kehadiran : ada
```

## 3. Jadual / Sheet
Tarikh disimpan sebagai teks `yyyy-MM-dd`, masa dalam zon Asia/Kuala_Lumpur.

### `Murid` (F-03, F-06, F-09)
| Field | Jenis | Wajib | Penerangan |
|-------|-------|-------|------------|
| id | teks | ya | UUID, unik |
| nama | teks | ya | Huruf besar, ruang berlebihan dibuang |
| kelas | teks | ya | Rujuk Kelas.kelas |
| aktif | boolean | ya | Default TRUE |
| dikemaskini | datetime | ya | Auto |
| rmt | boolean | ya | TRUE = murid RMT. Default FALSE |

Tab `Murid` menyimpan semua murid sekolah (anggaran 800). Peraturan: gabungan nama + kelas unik. Murid bertukar kelas dianggap rekod baharu melainkan admin mengeditnya.

### `Rehat` (F-04)
| Field | Jenis | Wajib | Penerangan |
|-------|-------|-------|------------|
| id | teks | ya | Unik |
| nama | teks | ya | Contoh: Rehat 1 |
| masa | teks | tidak | Contoh: 09:30 |
| susunan | nombor | ya | Turutan paparan |
| aktif | boolean | ya | Default TRUE |

### `Kelas` (F-04)
| Field | Jenis | Wajib | Penerangan |
|-------|-------|-------|------------|
| kelas | teks | ya | Unik; ditambah automatik semasa muat naik |
| rehat_id | teks | tidak | Kosong = belum ditetapkan |

### `Guru` (F-01, F-05)
| Field | Jenis | Wajib | Penerangan |
|-------|-------|-------|------------|
| id | teks | ya | Unik |
| nama | teks | ya | Unik |
| aktif | boolean | ya | Default TRUE |

### `Sesi` (F-06, F-07, F-08, F-09)
| Field | Jenis | Wajib | Penerangan |
|-------|-------|-------|------------|
| id | teks | ya | `tarikh_rehatId`, unik |
| tarikh | teks | ya | Tarikh rekod |
| rehat_id | teks | ya | Rujuk Rehat |
| guru_id | teks | ya | Penghantar pertama |
| dihantar_pada | datetime | ya | Auto |
| dikemaskini_oleh | teks | tidak | Guru atau ADMIN |
| dikemaskini_pada | datetime | tidak | Auto |
| versi | nombor | ya | Bermula 1, naik setiap perubahan |
| request_id | teks | ya | Elak hantaran berulang |

### `Kehadiran` (F-06, F-07, F-09, F-10, F-11)
| Field | Jenis | Wajib | Penerangan |
|-------|-------|-------|------------|
| sesi_id | teks | ya | Rujuk Sesi |
| tarikh | teks | ya | Untuk tapisan bulanan |
| murid_id | teks | ya | Rujuk Murid |
| nama | teks | ya | Salinan pada tarikh itu |
| kelas | teks | ya | Salinan pada tarikh itu |
| status | teks | ya | `HADIR` atau `TIDAK_HADIR` |

Unik: sesi_id + murid_id. Satu murid tidak boleh direkod dua kali pada tarikh yang sama.

### Pengiraan
- Jumlah hadir harian = baris `HADIR` pada tarikh itu.
- Peratus = `HADIR` ÷ semua baris dalam tempoh × 100, satu tempat perpuluhan. Dikira untuk keseluruhan, kelas dan murid.
- Tiada baris = papar "Tiada data", bukan 0%.

## 4. Access Control
PIN admin dan semakan role menyokong F-02. F-12 hanyalah pautan dan tidak menyimpan data.
| Data | R-01 Guru | R-02 Admin | Tanpa token |
|------|-----------|------------|-------------|
| Murid | CRU (pilih RMT, tambah, nyahaktif) | CRU (nyahaktif, tiada padam) | - |
| Rehat, Kelas | R | CRU | - |
| Guru | R | CRU | - |
| Sesi, Kehadiran | CR, U (≤ 3 hari) | CRU (semua tarikh) | - |
| PIN | - | Tukar | Cuba log masuk sahaja |

### Fungsi API
| Action | Role | Semakan di server |
|--------|------|-------------------|
| `login` | awam | PIN, had cubaan; role guru atau admin |
| `bootstrap` | R-01, R-02 | Token sah; pulangkan guru, rehat, kelas, murid aktif |
| `submitSesi` | R-01, R-02 | Tarikh bukan masa depan; guru: ≤ 3 hari; guru_id aktif; murid_id wujud; status sah; request_id; versi (jika konflik, tolak dan pulangkan rekod sedia ada) |
| `getHarian`, `getBulanan` | R-01, R-02 | Format tarikh atau bulan |
| `uploadMurid` | R-02 | Maksimum 2000 baris; nama dan kelas wajib; tiada pendua |
| `setRmt`, `tambahMurid`, `buangMurid` | R-01, R-02 | Murid wujud; nama dan kelas wajib; tiada pendua |
| `saveRehat`, `saveKelas`, `saveGuru` | R-02 | Rujukan wujud |
| `changePin` | R-02 | PIN 6–32 huruf atau angka (huruf besar/kecil dibezakan); PIN guru dan admin mesti berbeza; naikkan versi |

Semua tulisan menggunakan `LockService`.

## 5. Storan Fail
Tiada. Fail Excel dibaca dalam browser dan tidak disimpan.

## 6. Setup Function
`setupSystem()` dijalankan sekali daripada editor Apps Script.
- Cipta tab dan header:
  - `Murid`: id, nama, kelas, aktif, dikemaskini, rmt
  - `Rehat`: id, nama, masa, susunan, aktif
  - `Kelas`: kelas, rehat_id
  - `Guru`: id, nama, aktif
  - `Sesi`: id, tarikh, rehat_id, guru_id, dihantar_pada, dikemaskini_oleh, dikemaskini_pada, versi, request_id
  - `Kehadiran`: sesi_id, tarikh, murid_id, nama, kelas, status
- Data seed: Rehat 1 dan Rehat 2 (boleh diubah).
- Jana rahsia token dan dua PIN 6 digit rawak; PIN dipaparkan sekali dalam Execution log. Tiada PIN ditulis dalam kod atau Sheet.
- Bekukan baris header, tetapkan lajur tarikh sebagai teks.
- Selamat dijalankan semula: tidak memadam data dan tidak menukar PIN sedia ada.

## 7. Migrasi Data Sedia Ada
Senarai murid dimuat naik melalui F-03: lajur `NAMA` (atau `NAMA MURID`) ke `nama`, `KELAS` ke `kelas`. Selepas import, semak jumlah dengan fail asal. Rekod kehadiran lama tidak diimport.

## 8. Backup & Retention
Salin Sheet setiap bulan. Pada hujung tahun, simpan salinan dan mulakan tahun baharu. Tempoh simpanan mengikut arahan sekolah (perlu disahkan).
