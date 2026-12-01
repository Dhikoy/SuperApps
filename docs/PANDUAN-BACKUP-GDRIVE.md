# Panduan Backup ke Google Drive

Setelah terpasang, **setiap pukul 02:00** (dan setiap deploy) server mengirim salinan **terenkripsi** ke Google Drive. Salinan berisi:
- database terbaru (`backups/superapps_*.db.gz`)
- foto selfie & bukti koreksi (`data/`)
- pengaturan rahasia (`.env`)

| Jenis | Disimpan | Folder di Drive |
|---|---|---|
| Harian | 30 hari | `SuperApps-Backup/daily` |
| Bulanan (salinan pertama tiap bulan) | 1 tahun | `SuperApps-Backup/monthly` |

Kalau backup ke Drive tidak berhasil lebih dari 26 jam, Super Admin menerima **peringatan Telegram**.

File yang terlibat: `deploy/backup-offsite.sh`, `deploy/setup-backup-offsite.sh`, `deploy/backup-db.sh`, `deploy/cron-uptime.sh`

---

## Sebelum mulai

- [ ] Perubahan ini sudah di-deploy ke VPS (lewat Pull Request → merge → deploy otomatis)
- [ ] Ada akun Google untuk backup. **Disarankan akun khusus**, misalnya `backup.superapps@...`, dengan verifikasi 2 langkah aktif.
- [ ] Ada tempat aman untuk menyimpan 2 kunci enkripsi (password manager / brankas kantor)

---

## Langkah 1: Laptop, izinkan akses Google Drive

**1a. Pasang rclone.** Di PowerShell:
```powershell
winget install Rclone.Rclone
```
Tutup PowerShell, lalu buka lagi supaya perintah `rclone` dikenali.

**1b. Minta izin Google Drive**
```powershell
rclone authorize "drive" "eyJzY29wZSI6ImRyaXZlLmZpbGUifQ"
```
- Browser terbuka. Login dengan akun Google untuk backup, lalu klik **Allow / Izinkan**.
- Kode terakhir itu artinya "hanya boleh mengakses file buatan rclone sendiri". Isi Google Drive yang lain tetap tidak bisa dibaca dari server.
- Kembali ke PowerShell. Akan muncul:
  ```
  Paste the following into your remote machine --->
  eyJ0b2tlbiI6...   (teks panjang)
  <---End paste
  ```
- **Salin teks panjang di antara `--->` dan `<---End paste`.**

> Kalau nanti di langkah 2 muncul "kode tidak dikenali", ulangi dengan `rclone authorize "drive"` (tanpa kode tambahan), lalu salin teks yang diawali `{"access_token"`.

---

## Langkah 2: VPS, pasang backup

Masuk ke VPS (`ssh root@31.97.187.110`), lalu:
```bash
cd /var/www/superappsBCI
bash deploy/setup-backup-offsite.sh
```
1. Tempel teks dari langkah 1b, lalu Enter.
2. Muncul kotak **SIMPAN SEKARANG** berisi `password` dan `password2`.
   **Simpan keduanya di password manager atau brankas kantor SEBELUM melanjutkan.**
   Tanpa kedua kunci ini, backup tidak bisa dibuka kalau server hilang.
3. Ketik `SUDAH`, lalu Enter. Layar dibersihkan dan backup pertama berjalan (1–3 menit).

✔ Berhasil kalau muncul `Backup offsite OK: daily/superapps_....tar` dan daftar file di bagian akhir.

---

## Langkah 3: Cek di Google Drive

Buka drive.google.com dengan akun backup. Akan ada folder **SuperApps-Backup** berisi file dan folder bernama **acak**. **Itu normal**, karena semuanya terenkripsi. Isinya hanya bisa dibaca lewat rclone dengan kunci tadi.

⛔ Jangan bagikan folder ini, dan jangan ubah atau hapus isinya manual.

---

## Langkah 4: Latihan pemulihan (wajib sekali, ulangi tiap 3 bulan)

Backup yang belum pernah dicoba dipulihkan belum terbukti bisa dipakai. Latihan ini **tidak menyentuh** database asli.

```bash
mkdir -p /root/uji-restore && cd /root/uji-restore
rclone lsl superapps-crypt:daily/
```
Pilih nama file terbaru, lalu:
```bash
rclone copy superapps-crypt:daily/superapps_TANGGAL_JAM.tar .
tar xf superapps_TANGGAL_JAM.tar
ls -la
gunzip -c backups/superapps_*.db.gz > uji.db
sqlite3 uji.db "SELECT COUNT(*) FROM User;"
```
✔ Muncul jumlah karyawan, dan folder `data/` serta file `.env` ikut kembali.

Bersihkan setelahnya:
```bash
cd /root && rm -rf /root/uji-restore
```

---

## Kalau server hilang total (pemulihan ke VPS baru)

Yang dibutuhkan: **akun Google backup** + **password & password2** yang disimpan tadi.

1. Siapkan VPS baru sampai kode aplikasi ada (lihat `PANDUAN-DEPLOY-GITHUB.md`).
2. Di laptop, ulangi langkah 1b dan salin teksnya.
3. Di VPS baru, jalankan mode **pulihkan**. Mode ini memakai kunci lama dan tidak membuat backup baru:
```bash
bash /var/www/superappsBCI/deploy/setup-backup-offsite.sh --pulihkan
```
   Tempel teks dari langkah 2, lalu ketik `password` dan `password2` lama. Tulisannya memang tidak terlihat saat diketik.
   ✔ Kunci benar kalau daftar file yang muncul bernama `superapps_....tar`. Kalau namanya acak atau kosong, berarti kuncinya salah: `rclone config delete superapps-crypt`, lalu ulangi.
4. Ambil dan buka backup terbaru seperti langkah 4. Lalu:
   - salin `.env` ke `/var/www/superappsBCI/.env`
   - salin `data/` ke `/var/www/superappsBCI/data/`
   - `gunzip -c backups/superapps_*.db.gz > /var/lib/superappsBCI/superappsBCI.db`
5. `pm2 restart superappsBCI`, lalu cek website.

---

## Pemeriksaan rutin

| Kapan | Cek |
|---|---|
| Mingguan | `tail -20 /var/log/superapps-backup.log`. Harus ada `Backup offsite OK` setiap hari |
| Bulanan | Kuota Google Drive. Satu salinan saat ini ±80 MB, total ±3,5 GB, dan akan bertambah seiring jumlah foto |
| Tiap 3 bulan | Latihan pemulihan (langkah 4) |
