# Edit presensi oleh HRD dan Super Admin

**Tujuan:** karyawan yang sudah datang tapi lupa absen tercatat Terlambat/Alpha. Karyawan mengonfirmasi ke HRD, lalu HRD atau Super Admin memperbaiki clock in, clock out, dan status dari Detail Presensi (Laporan Presensi).

## Alur
1. HRD atau Super Admin klik **Edit** di baris, mengisi clock in, clock out, status, dan catatan (wajib). Perubahan langsung berlaku.
2. Kotak **Catatan Verifikasi** di bawah baris menampilkan perubahan, catatan, dan verifikatornya. Karyawan melihatnya (hanya baca) di Profil.
3. Nilai lama dan baru masuk Audit Log.

## Pengajuan karyawan (25 Nov 2026)
1. Di Profil → Presensi Bulan Ini, baris Terlambat/Alpha punya tombol **Ajukan perbaikan** di kolom kiri (berubah jadi **Pending** setelah dikirim): jam masuk, alasan, foto bukti. Jam pulang tidak perlu diajukan.
2. Pengajuan menunggu (pending) dan presensi belum berubah. HRD dan Super Admin melihatnya di dashboard, Laporan Presensi, Koreksi Absensi, dan Telegram.
3. **Setujui** membuka form berisi jam usulan yang masih bisa diubah. Status default dihitung dari shift. **Tolak** tidak mengubah presensi dan karyawan boleh mengajukan lagi.
4. Foto bukti disimpan di `data/selfies/<nik>/` dan hanya bisa dilihat pemiliknya, HRD, dan Super Admin.

## Aturan
- Hanya HRD dan Super Admin. Role Admin tidak bisa menyetujui koreksi.
- Koreksi dari Telegram cukup disetujui salah satu. Selama masih menunggu, presensi yang sama tidak bisa diedit.
- Koreksi Telegram mengikuti pemeriksaan yang sama: jam valid, ada perubahan, satu pengajuan menunggu per hari, clock in wajib. Statusnya dihitung dari shift hari itu.
- Hadir/Terlambat wajib punya clock in. Format jam HH:MM.
- Filter Dari–Sampai tanggal ada di bulan terpilih, khusus tabel detail.

## Data
Tiga kolom nullable baru di `AttendanceCorrection`: `requestedStatus`, `reviewNote`, dan `evidencePath`.

## Riwayat keputusan (24 Nov 2026)
1. Wajib dua verifikasi (Super Admin + HRD).
2. Setelah uji coba: edit Super Admin langsung berlaku. Larangan mengedit presensi sendiri tidak diperlukan.
3. Edit HRD juga langsung berlaku, karena karyawan sudah konfirmasi ke HRD. Verifikasi dua tahap dihapus.

## Di luar cakupan
Filter tanggal untuk export, membuat baris untuk hari yang belum punya presensi, mengosongkan jam yang sudah terisi.
