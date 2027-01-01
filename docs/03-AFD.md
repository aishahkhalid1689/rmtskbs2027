# AFD: e-RMT SK Batu Sembilan

## 1. Overview
Guru membuka e-RMT melalui Portal HEM, memasukkan PIN sekali sahaja, memilih nama, dan menanda murid yang tidak hadir. Admin mengurus senarai dan tetapan dengan PIN berasingan.

## 2. Senarai Skrin
| ID | Skrin | Role | Feature | Tujuan | Data (rujuk BSD) |
|----|-------|------|---------|--------|------------------|
| S-01 | Masuk | R-01 | F-01, F-12 | PIN dan pilih nama | Guru |
| S-02 | Dashboard | R-01, R-02 | F-09, F-08 | Ringkasan hari ini | Murid, Sesi, Kehadiran, Rehat |
| S-03 | Kehadiran | R-01, R-02 | F-06, F-07, F-08 | Tanda dan betulkan | Murid, Kelas, Rehat, Sesi, Kehadiran |
| S-04 | Laporan | R-01, R-02 | F-10, F-11, F-09 | Harian dan bulanan | Sesi, Kehadiran |
| S-05 | Murid RMT | R-01 (lihat), R-02 | F-03 | Senarai dan muat naik | Murid |
| S-06 | Tetapan | R-02 | F-04, F-05, F-02 | Rehat, guru, PIN | Rehat, Kelas, Guru |
| S-07 | PIN Admin | R-02 | F-02 | Log masuk admin | Script Properties |

## 3. Key User Journeys

### Journey: Kali pertama pada telefon (R-01)
1. Tekan kad RMT di Portal HEM, S-01 dibuka.
2. Masukkan PIN. Jika salah: "PIN tidak betul".
3. Pilih nama. Seterusnya S-02.
4. Lawatan berikutnya: terus ke S-02; nama terakhir dipaparkan dan boleh ditukar.

### Journey: Tanda kehadiran (R-01)
1. Di S-02 tekan "Tanda kehadiran".
2. Di S-03 pilih waktu rehat. Tarikh ialah hari ini.
3. Semua murid dipaparkan sebagai Hadir, dikumpulkan ikut kelas.
4. Tekan nama yang tiada; status bertukar kepada Tidak hadir.
5. Tekan "Hantar". Sahkan ringkasan "38 hadir, 2 tidak hadir".
6. Online: "Rekod disimpan". Offline: "Disimpan pada telefon, akan dihantar".

Rekod hanya dikira selepas Hantar ditekan, walaupun semua murid hadir.

### Journey: Betulkan rekod (R-01)
1. Di S-03 pilih tarikh (hari ini hingga 3 hari lepas) dan waktu rehat.
2. Ubah status, tekan "Kemas kini".
3. Tarikh lebih lama: dipaparkan baca sahaja dengan nota "Hubungi admin".

### Journey: Sesi sudah direkodkan (R-01)
1. Jika guru lain sudah menghantar sesi sama, sistem papar nama dan masa.
2. Guru pilih "Lihat rekod" atau "Ganti". Rekod offline yang bertembung tidak menimpa tanpa pengesahan.

### Journey: Muat naik senarai (R-02)
1. Buka S-07, masukkan PIN admin, terus ke S-05.
2. Pilih fail Excel (NAMA, KELAS).
3. Pratonton: bilangan baharu, dikekalkan, akan dinyahaktifkan, baris bermasalah.
4. Tekan "Sahkan". Rekod lama tidak dipadam.
5. Jika ada kelas belum mempunyai waktu rehat, pergi ke S-06.

### Journey: Tetapan (R-02)
1. Di S-06 cipta waktu rehat (nama, masa).
2. Tandakan kelas bagi setiap waktu rehat. Satu kelas satu waktu.
3. Tambah atau nyahaktif nama guru; tukar PIN jika perlu.

### Journey: Laporan (R-01, R-02)
1. Buka S-04, pilih "Harian" (tarikh) atau "Bulanan" (bulan).
2. Harian: jumlah hadir dan tidak hadir ikut waktu rehat.
3. Bulanan: peratus keseluruhan, ikut kelas, ikut murid.
4. Tekan "Cetak / PDF" jika perlu.

## 4. App Flow Diagram
```mermaid
flowchart TD
  PH[Portal HEM] --> T{Token sah?}
  T -- Tidak --> S01[S-01 Masuk]
  S01 -- PIN salah --> S01
  S01 --> S02[S-02 Dashboard]
  T -- Ya --> S02
  S02 --> S03[S-03 Kehadiran]
  S03 --> H{Online?}
  H -- Ya --> OK[Simpan ke Sheet]
  H -- Tidak --> Q[Barisan pada telefon]
  Q --> OK
  OK --> S02
  S02 --> S04[S-04 Laporan]
  S02 --> S05[S-05 Murid RMT]
  S02 --> S07[S-07 PIN Admin]
  S07 --> S06[S-06 Tetapan]
  S07 --> S05
```

## 5. Navigasi
- Guru: Dashboard, Kehadiran, Laporan, Murid RMT.
- Admin (selepas S-07): ditambah Tetapan dan butang muat naik.
- Laptop: menu di sisi kiri. Telefon: menu di bawah.

## 6. Keadaan Khas
| Skrin | Kosong | Ralat |
|-------|--------|-------|
| S-01 | "Tiada nama guru. Minta admin tambah." | PIN salah, dikunci sementara, perlu internet untuk kali pertama |
| S-02 | "Belum ada rekod hari ini" | Offline: papar data terakhir dengan masa kemas kini |
| S-03 | "Tiada murid untuk waktu rehat ini" | Gagal hantar: kekal dalam barisan dengan butang "Cuba lagi" |
| S-04 | "Tiada rekod untuk tempoh ini" | Offline: laporan memerlukan internet |
| S-05 | "Muat naik senarai murid" | Lajur tidak lengkap, nama berganda |

Semasa memuat, papar penunjuk "Sedang memuatkan". Token tamat atau PIN ditukar: kembali ke S-01 tanpa membuang barisan rekod.

## 7. Notifikasi & Automasi
Tiada email atau WhatsApp. Lencana dalam sistem menunjukkan bilangan rekod yang belum dihantar.
