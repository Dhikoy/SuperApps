# Risiko SuperApps Saat Ini

Dicek langsung di kode dan server per **1 Desember 2026**. Diurutkan dari yang paling berbahaya.

| # | Risiko | Tingkat | Status |
|---|---|---|---|
| 1 | Backup database hanya ada di VPS yang sama | 🔴 Tinggi | ✅ Aktif sejak 1 Des 2026 (Google Drive, terenkripsi) |
| 2 | Karyawan keluar masih bisa login sampai 30 hari | 🔴 Tinggi | ✅ Diperbaiki, live sejak 2 Des 2026 |
| 3 | Deteksi wajah & lokasi presensi bisa diakali | 🟠 Sedang | ✅ Lokasi GPS diperketat, live sejak 2 Des 2026 |
| 4 | Setiap merge langsung ke website asli, tanpa server uji | 🟠 Sedang | Belum |
| 5 | Lokasi Senopati ditimpa ulang setiap deploy | 🟡 Rendah | ✅ Diperbaiki (belum di-deploy) |
| 6 | Aplikasi restart diam-diam karena batas memori | 🟡 Rendah | ✅ Diperbaiki (belum di-deploy) |

---

## 1. Backup database hanya ada di VPS yang sama 🔴

**Situasi:** `deploy/backup-db.sh` membuat backup setiap pukul 02:00 dan menyimpannya di `/var/www/superappsBCI/backups/` selama 14 hari. Semuanya **di server yang sama** dengan database aslinya.

**Akibat bila terjadi:** VPS rusak, akun Hostinger diretas, server terhapus, atau salah perintah `rm` → database **dan semua backup-nya hilang bersamaan**. Data karyawan, presensi, cuti, keuangan, aset, serta foto selfie tidak bisa dikembalikan.

**Solusi:** kirim salinan backup (terenkripsi) ke tempat lain secara otomatis setiap hari.

**✅ Sudah diterapkan:** setiap backup lokal (jadwal harian & setiap deploy) ikut dikirim terenkripsi ke folder `SuperApps-Backup` di Google Drive. Harian disimpan 30 hari, bulanan 1 tahun. Peringatan Telegram bila gagal > 26 jam. Kunci enkripsi disimpan di luar server. Panduan & cara pemulihan: `PANDUAN-BACKUP-GDRIVE.md`.

---

## 2. Karyawan keluar masih bisa login sampai 30 hari 🔴

**Situasi:** login memakai token (JWT) yang berlaku **30 hari** dan tidak bisa dicabut dari server. Reset password atau penonaktifan akun tidak mengeluarkan perangkat yang sudah login.

**Akibat bila terjadi:** karyawan yang resign atau dipecat, atau HP karyawan yang hilang, masih bisa membuka data perusahaan dan melakukan presensi sampai tokennya kedaluwarsa.

Terkait:
- Kewajiban "ganti password" (`mustChangePassword`) baru dicek di **browser**, belum di server.
- HRD bisa mereset password akun **Direksi, Keuangan, dan Admin**. Sebaiknya akun setingkat itu hanya bisa direset Super Admin.

**Solusi:** simpan "versi sesi" per akun. Reset password atau penonaktifan menaikkan versinya, sehingga semua token lama langsung tidak berlaku. Tambahkan juga tombol "Keluarkan dari semua perangkat" untuk HRD.

**✅ Sudah diterapkan:**
- Setiap permintaan mencocokkan token dengan database (`sessionVersion`). Akun yang **dihapus**, **direset passwordnya** (OTP / HRD), atau **dikeluarkan** langsung ditolak di semua perangkat.
- Ganti password sendiri: perangkat lain keluar, perangkat yang dipakai tetap masuk.
- Role, nama, dan User ID dibaca dari database, jadi perubahan role langsung berlaku tanpa login ulang.
- Tombol **"Keluarkan dari semua perangkat"** ada di panel **Profil** karyawan (Karyawan → Profil).
- Wajib ganti password kini ditegakkan di **server**: selama belum diganti, semua API selain login/sesi/ganti password ditolak (403).
- HRD **tidak bisa** mereset atau mengeluarkan akun Admin, Direksi, dan Keuangan. Hanya Super Admin yang bisa.

---

## 3. Deteksi wajah & lokasi presensi bisa diakali 🟠

**Situasi:** deteksi wajah (MediaPipe) **hanya berjalan di browser**. Server menerima foto apa pun yang dikirim langsung ke API presensi. Koordinat GPS dikirim oleh HP, jadi bisa dipalsukan dengan aplikasi *fake GPS*.

**Akibat bila terjadi:** karyawan yang paham teknis bisa absen tanpa wajah atau dari rumah.

**Solusi (pilih sesuai kebutuhan):** pemeriksaan wajah ulang di server, kewajiban terhubung ke WiFi kantor, atau pemeriksaan acak oleh HRD lewat laporan selfie.

**✅ Keputusan:** lokasi GPS dari HP tetap dipercaya, tetapi pemeriksaannya diperketat (`src/lib/gps-check.ts`):
- **Web:** koordinat harus masuk akal, dan akurasi GPS wajib dikirim dengan nilai **maksimal ±100 m**. Lokasi kasar dari IP atau laptop ditolak. HP selalu mengambil lokasi baru, bukan dari cache. Layar clock-in memberi peringatan bila sinyal kurang akurat.
- **Telegram:** lokasi yang **diteruskan (forward)**, **dari daftar tempat**, **lebih tua dari 2 menit**, atau **titik yang dipilih manual di peta** ditolak. Yang diterima hanya lokasi saat ini lewat tombol 📍.
- Deteksi wajah tetap seperti sekarang (di browser).

⚠️ Setelah deploy, **uji sekali clock-in lewat Telegram dengan HP sungguhan** (Android dan iPhone bila ada), di luar jam absen. Aturan "titik di peta" mengandalkan Telegram yang hanya menyertakan akurasi untuk lokasi GPS asli.

---

## 4. Setiap merge langsung ke website asli 🟠

**Situasi:** merge ke `main` → GitHub langsung men-deploy ke appsbci.com. Tes otomatis memang mencegah kode yang gagal build, tetapi **tidak** menangkap kesalahan alur atau tampilan.

**Akibat bila terjadi:** bug baru langsung dialami seluruh karyawan, misalnya pada jam absen pagi.

**Solusi:** server uji (`staging.appsbci.com`) dengan salinan data, tempat HRD mencoba fitur sebelum dirilis. Sementara itu: jangan merge saat jam masuk dan jam pulang kantor.

---

## 5. Lokasi Senopati ditimpa ulang setiap deploy 🟡

**Situasi:** `npm run db:seed-offices` ikut berjalan di setiap deploy (`deploy/vps-update.sh`) dan **mengembalikan** nama, koordinat, dan radius kantor Senopati ke nilai di kode.

**Akibat bila terjadi:** perubahan lokasi atau radius Senopati yang dibuat HRD lewat aplikasi hilang saat deploy berikutnya. Pola masalahnya sama dengan koreksi presensi yang tertimpa sebelumnya.

**Solusi:** skrip hanya **membuat** lokasi bila belum ada, tanpa mengubah yang sudah ada.

**✅ Sudah diterapkan:** `scripts/seed-offices.ts` kini melewati lokasi yang sudah ada (`SKIP`). Diuji: radius & status nonaktif yang diubah HRD tetap bertahan setelah skrip dijalankan ulang.

---

## 6. Aplikasi restart diam-diam karena batas memori 🟡

**Situasi:** `deploy/ecosystem.config.cjs` membatasi memori aplikasi di **512 MB**. Saat dicek, aplikasi sudah memakai **488 MB**, sementara RAM server baru terpakai 10%.

**Akibat bila terjadi:** PM2 me-restart aplikasi saat sedang ramai. Pengguna sesekali mengalami error atau loading lama.

**Solusi:** naikkan `max_memory_restart` ke `1G`, lalu pantau dengan `pm2 status` (kolom ↺ = jumlah restart).

**✅ Sudah diterapkan:** `deploy/ecosystem.config.cjs` → `max_memory_restart: "1G"`. Berlaku saat deploy berikutnya (vps-update.sh memulai ulang PM2 dari file ini).

---

## Catatan lain (bukan risiko keamanan)

- Batas percobaan login & lupa password disimpan di memori aplikasi, jadi ter-reset setiap kali aplikasi restart. Cukup untuk satu server.
- Password master hanya aktif di production bila `MASTER_PASSWORD` diisi di `.env` server. Pastikan baris itu **tidak** diisi di server, atau gunakan password yang sangat panjang.
