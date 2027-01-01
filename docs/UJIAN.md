# Keputusan pelan testing (IPD 6)

"Automatik" = dijalankan dengan tiruan Apps Script dan browser, bukan data sebenar.

| Ujian | Lulus bila | Automatik | Di sistem sebenar |
|-------|-----------|-----------|-------------------|
| PIN salah (11 kali) | Ditolak dan dikunci sementara | Lulus | [ ] |
| Akses admin | Token guru ditolak untuk muat naik | Lulus | - (semakan server) |
| Muat naik semula | Tiada pendua | Lulus | [ ] |
| Had pembetulan | 3 hari diterima, 4 ditolak | Lulus | [ ] |
| Offline | Satu rekod sahaja sampai | Lulus | [ ] |
| Dua guru | Amaran, tiada timpa senyap | Lulus | [ ] |
| Peratus | 10 murid, 5 hari, 5 tidak hadir = 90.0% | Lulus | [ ] |
| PIN ditukar | Diminta PIN baharu, barisan kekal | Lulus | [ ] |
| Mobile | Tiada tatal mendatar, butang mudah ditekan | Lulus (saiz skrin tiruan) | [ ] |

Menjalankan ujian API: `node --test tests/api.test.js`
