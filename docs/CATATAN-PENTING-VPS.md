# Catatan Penting VPS SuperApps

Pegangan untuk merawat server `srv1831081` (appsbci.com). Pelajari dari atas ke bawah.

---

## 1. Pahami petanya dulu

```
Pengunjung → appsbci.com
   → Nginx            (pintu depan, meneruskan ke aplikasi)
   → PM2              (penjaga yang menyalakan aplikasi & restart otomatis bila crash)
   → Next.js :3000    (aplikasi SuperApps)
   → SQLite           (database)
```

| Lokasi | Isi | Bisa dibuat ulang? |
|---|---|---|
| `/var/lib/superappsBCI/superappsBCI.db` | **Database** (karyawan, presensi, task, keuangan) | ❌ TIDAK |
| `/var/www/superappsBCI/data/` | **Foto** selfie & bukti koreksi presensi | ❌ TIDAK |
| `/var/www/superappsBCI/.env` | **Rahasia**: kunci login, token bot, password master | ❌ TIDAK |
| `/var/www/superappsBCI/backups/` | Cadangan database harian (disimpan 14 hari) | – |
| `/var/www/superappsBCI/` (sisanya) | Kode, `.next`, `node_modules` | ✅ ya, lewat deploy |
| `/etc/nginx/` | Pengaturan Nginx & HTTPS | ⚠️ hati-hati |

> **Yang paling penting dijaga: database, folder `data/`, dan `.env`.**

---

## 2. Navigasi dasar Linux

| Perintah | Fungsi |
|---|---|
| `pwd` | Saya sedang di folder mana? |
| `ls -la` | Isi folder (termasuk file tersembunyi) |
| `cd /var/www/superappsBCI` | Masuk ke folder aplikasi |
| `cd ..` / `cd ~` | Naik satu folder / kembali ke folder rumah |
| `less nama-file` | Baca file (`q` untuk keluar) |
| **Tab** | Lengkapi nama otomatis, supaya tidak salah ketik |
| `Ctrl + C` | Hentikan perintah yang sedang berjalan |
| `exit` | Keluar dari server |

Tanda `#` di akhir prompt = Anda **root** (kuasa penuh). Baca ulang setiap perintah sebelum menekan Enter.

---

## 3. Lima perintah wajib hafal

```bash
pm2 status                              # aplikasi hidup? harus "online"
pm2 logs superappsBCI --lines 50        # lihat error (Ctrl+C untuk keluar)
pm2 restart superappsBCI                # nyalakan ulang aplikasi (data aman)
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3000/api/health   # harus 200
bash /var/www/superappsBCI/deploy/backup-db.sh                              # buat cadangan sekarang
```

Cek rutin tambahan:
```bash
df -h /        # ruang disk — waspada bila Use% > 90%
free -h        # sisa memori
ls -lh /var/www/superappsBCI/backups | tail -5   # cadangan terbaru ada?
```

---

## 4. Prosedur darurat: website tidak bisa dibuka

Kerjakan berurutan. Berhenti begitu website kembali normal.

1. `pm2 status`. Kalau bukan `online`, lanjut ke langkah 2.
2. `pm2 logs superappsBCI --lines 50`. Foto bagian error yang berwarna merah.
3. `pm2 restart superappsBCI`, tunggu 10 detik, lalu cek `/api/health`.
4. Aplikasi `online` tetapi web tetap mati? Jalankan `nginx -t && systemctl reload nginx`.
5. Masih gagal? Jangan coba-coba perintah lain. Kirim foto error ke tim.

---

## 5. Backup & restore

**Backup** berjalan otomatis setiap hari lewat cron. Backup manual: `bash deploy/backup-db.sh`.
Wajib dilakukan sebelum deploy, sebelum mengedit `.env`, dan sebelum menjalankan skrip apa pun.

**Restore** (mengembalikan database dari cadangan). Latih dulu didampingi tim.
```bash
pm2 stop superappsBCI
cp /var/lib/superappsBCI/superappsBCI.db /var/lib/superappsBCI/superappsBCI.db.sebelum-restore
gunzip -c /var/www/superappsBCI/backups/superapps_TANGGAL_JAM.db.gz > /var/lib/superappsBCI/superappsBCI.db
pm2 start superappsBCI
```
Ganti `TANGGAL_JAM` dengan nama file cadangan yang diinginkan (lihat dengan `ls backups`).

---

## 6. Alur update (deploy)

Dijalankan dari **laptop Windows**, bukan dari VPS:
```powershell
powershell -ExecutionPolicy Bypass -File deploy/deploy-from-windows.ps1
```
Prosesnya: kemas kode → unggah → pasang library → migrasi database → build (5–15 menit) → restart.
Jangan tutup jendela sampai muncul `SUKSES`. Kalau gagal, website lama biasanya masih jalan. Baca pesan errornya dulu.

Checklist sebelum deploy:
- [ ] Sudah dites di laptop (`npm run build` lolos)
- [ ] Backup database server sudah dibuat
- [ ] Deploy di luar jam sibuk (bukan jam absen masuk atau pulang)

---

## 7. ⛔ Larangan keras di server

| Jangan | Akibatnya |
|---|---|
| `npm run db:seed` | **Menghapus isi banyak tabel** (stok, transaksi POS, dll.) |
| `rm -rf ...` | File terhapus permanen, tidak ada tempat sampah |
| Mengedit `.env` tanpa `cp .env .env.bak` dulu | Login, bot, atau database bisa mati |
| Menunjukkan isi `.env` ke orang lain | Siapa pun bisa masuk sebagai akun mana saja |
| Mengganti atau menghapus `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` di `.env` | Notifikasi HP semua karyawan berhenti; tiap orang harus mengaktifkan ulang di Profil |
| `pm2 delete superappsBCI` tanpa `pm2 start` lagi | Website mati |
| Mengunggah `dev.db` dari laptop | Data asli tertimpa data uji |

---

## 8. Masalah yang belum diperbaiki (per 28 Nov 2026)

1. `deploy/vps-update.sh` menjalankan `db:fix-attendance-today` dan `db:fix-attendance-phantom` pada setiap deploy. Keduanya bisa **membatalkan koreksi presensi yang sudah disetujui HRD**.
2. `deploy/deploy-from-windows.ps1` ikut mengemas folder `data/` dari laptop, sehingga foto uji ikut masuk ke server.
3. Deploy berikutnya membawa migrasi yang membangun ulang tabel `User`. **Backup dulu.**

---

## 9. Urutan belajar yang disarankan

1. **Linux dasar**: navigasi, membaca file, izin file (`ls -la`, `chmod`)
2. **PM2**: status, logs, restart, `pm2 save`
3. **Backup & restore**: latih restore di salinan, jangan langsung di server asli
4. **Nginx**: alur domain ke port 3000, `nginx -t`
5. **Deploy**: pahami isi `deploy/vps-update.sh` baris per baris
6. **Lanjutan**: HTTPS (certbot), cron (`crontab -l`), firewall (`ufw status`)
