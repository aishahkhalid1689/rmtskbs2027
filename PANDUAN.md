# e-RMT: Panduan Fasa 0 dan Fasa 1

Guna akaun Google rasmi sekolah atau unit HEM.

## Fasa 0: Sheet, setupSystem() dan repo

1. Buka https://sheets.new dan namakan `e-RMT SK Batu Sembilan`. Jangan kongsi selain dengan admin.
2. Dalam Sheet: **Extensions > Apps Script**.
3. Padam kod contoh, tampal seluruh isi `apps-script/Code.gs`, tekan **Save**.
4. Di bar atas pilih fungsi `setupSystem`, tekan **Run**.
5. Benarkan akses. Jika keluar "Google hasn't verified this app": **Advanced > Go to (nama projek)**. Ini skrip anda sendiri.
6. Buka **Execution log** dan catat `PIN GURU` dan `PIN ADMIN`. Ia tidak dipaparkan lagi.
7. Repo GitHub sudah ada.

**Semak:** enam tab wujud (Murid, Rehat, Kelas, Guru, Sesi, Kehadiran) dan Rehat mempunyai Rehat 1 dan Rehat 2.
Tab kosong `Sheet1` boleh dibiarkan atau dipadam.

Terlupa PIN: jalankan `resetPin`. Dua PIN baharu dijana dan semua telefon perlu masuk semula.

## Fasa 1: API, akses dan rangka skrin

1. Dalam Apps Script: **Deploy > New deployment**, pilih jenis **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
2. Salin URL yang berakhir dengan `/exec`. Buka dalam browser: patut keluar `{"ok":true,"message":"e-RMT API aktif"}`.
3. Di GitHub, buka `web/config.js`, tekan ikon pensel, tampal URL antara tanda petik `API_URL`, kemudian **Commit changes** pada branch yang sama.
4. Dalam tab `Guru`, isi satu baris untuk ujian: `G1` | nama anda | `TRUE`. (Skrin urus guru dibina pada Fasa 2.)
5. Muat turun ZIP repo (butang **Code > Download ZIP**), ekstrak, dan buka `web/index.html` di laptop.

Setiap kali `Code.gs` diubah: **Deploy > Manage deployments > Edit > Version: New version > Deploy**.

## Senarai semak ujian

| Ujian | Lulus bila |
|-------|-----------|
| Masuk PIN salah | "PIN tidak betul" |
| Masuk PIN guru, pilih nama | Dashboard keluar dengan nama anda |
| Tutup dan buka semula | Terus ke Dashboard, tanpa PIN |
| Tekan Admin, masuk PIN guru | Ditolak |
| Tekan Admin, masuk PIN admin | Menu Tetapan muncul |
| Tekan Keluar | Diminta PIN semula |
| PIN salah 10 kali | "Terlalu banyak cubaan", dikunci 15 minit |

Buat ujian kunci paling akhir.

## Fasa 2: Tetapan dan muat naik murid

Kemas kini dahulu:
1. Apps Script: ganti seluruh kod dengan `apps-script/Code.gs` yang baharu, **Save**.
2. **Deploy > Manage deployments > Edit > Version: New version > Deploy**. URL kekal sama.
3. Muat turun ZIP semula dan buka `web/index.html`.

Kemudian, sebagai admin:
1. **Tetapan**: isi masa waktu rehat dan tambah nama guru.
2. **Murid RMT**: muat naik fail Excel **semua murid sekolah** (lajur `NAMA` atau `NAMA MURID`, dan `KELAS`), semak pratonton, tekan **Sahkan**.
3. **Pilih murid RMT**: pilih kelas, tandakan murid, tekan **Simpan pilihan**. Guru juga boleh buat langkah ini.
4. **Tetapan > Kelas**: pilih waktu rehat bagi setiap kelas, tekan **Simpan kelas**.

| Ujian | Lulus bila |
|-------|-----------|
| Muat naik senarai | Jumlah murid sama dengan fail |
| Muat naik fail sama sekali lagi | "0 baharu", tiada nama berganda |
| Kelas belum ada waktu rehat | Amaran keluar (bagi kelas yang ada murid RMT) |
| Tandakan murid, simpan | Jumlah murid RMT betul |
| Tambah murid, kemudian Buang | Muncul, kemudian hilang |
| Tambah nama guru | Muncul di skrin pilih nama |
| Tukar PIN | Semua telefon diminta PIN baharu |

## Fasa 3: Kehadiran

Kemas kini `Code.gs`, deploy **New version**, dan muat turun ZIP semula (sama seperti Fasa 2).

Sebelum uji: ada nama guru, murid RMT sudah ditandakan, dan setiap kelas mereka ada waktu rehat.

1. Log masuk guru, pilih nama, tekan **Kehadiran**.
2. Pilih waktu rehat. Tekan nama murid yang tidak hadir.
3. Tekan **Hantar** dan sahkan.

| Ujian | Lulus bila |
|-------|-----------|
| Hantar | Rekod masuk tab `Sesi` dan `Kehadiran` |
| Ubah dan tekan Kemas kini | Status berubah, tiada baris berganda |
| Guru lain buka sesi sama | Nama guru dan masa dipaparkan, pilih Lihat rekod atau Ganti |
| Tarikh 3 hari lepas | Boleh diubah |
| Tarikh 4 hari lepas (guru) | Baca sahaja |

Internet masih diperlukan. Simpanan offline dibina pada Fasa 4.

## Fasa 4: Offline (PWA)

`Code.gs` tidak berubah. Offline hanya boleh diuji apabila laman dibuka melalui `https`, bukan fail ZIP, jadi terbitkan di Cloudflare (pelan percuma). Nama butang mungkin berbeza sedikit.

1. Log masuk https://dash.cloudflare.com.
2. **Workers & Pages > Create application > Import a repository**, sambung GitHub dan pilih `rmtskbs2027`.
3. Project name: `ermt-skbs` (mesti sama dengan `wrangler.jsonc`). Build command kosong. Deploy command: `npx wrangler deploy`.
4. Production branch: `claude/gifted-thompson-dzkbib`. Tekan **Deploy**, kemudian buka URL `.workers.dev` di telefon dalam Chrome (Android) atau Safari (iPhone).
5. Pilih **Add to Home Screen**, buka dari ikon, masuk PIN, pilih nama, dan buka **Kehadiran** sekali semasa online.

| Ujian (di telefon) | Lulus bila |
|-------|-----------|
| Mod pesawat, buka aplikasi, tanda, Hantar | "Disimpan pada telefon, akan dihantar" |
| Matikan mod pesawat dan biarkan aplikasi terbuka | Lencana "belum dihantar" hilang, satu rekod sahaja dalam Sheet |
| Dua telefon hantar sesi sama | Amaran, tiada timpa senyap |

Rekod hanya dihantar semasa aplikasi terbuka (atau apabila dibuka semula).

## Fasa 5: Dashboard, laporan dan cetak

Kemas kini `Code.gs` dan deploy **New version**. Laman di Cloudflare dikemas kini sendiri.

| Ujian | Lulus bila |
|-------|-----------|
| Dashboard selepas hantar kehadiran | Hadir hari ini dan "38/40 hadir" sama dengan Sheet |
| Laporan harian | Jumlah hadir dan tidak hadir betul bagi setiap waktu rehat |
| Laporan bulanan | Peratus sama dengan kiraan manual (hadir / semua rekod x 100) |
| Cetak / PDF | Menu dan butang tidak ikut dicetak |

## Cetak senarai murid RMT

Buka **Murid RMT** dan tekan **Muat turun Excel** atau **Cetak / PDF** (guru dan admin). Hanya pilihan yang sudah disimpan dicetak. `Code.gs` tidak berubah.
