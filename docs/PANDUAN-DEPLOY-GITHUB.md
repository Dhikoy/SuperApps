# Panduan Deploy Otomatis dari GitHub

Setelah selesai: **push ke `main` → GitHub mengecek (tes + build) → kalau lolos, VPS otomatis update.**

```
git push ke main
  → GitHub Actions: npm ci, typecheck, tes, build      (gagal = BERHENTI, server aman)
  → SSH ke VPS dengan kunci khusus (hanya bisa menjalankan deploy/github-deploy.sh)
  → VPS: git pull dari GitHub (Deploy Key, hanya-baca)
  → deploy/vps-update.sh: migrasi DB, backup, build, pm2 restart
```

File yang terlibat:
- `.github/workflows/deploy.yml`: robot GitHub
- `deploy/github-deploy.sh`: dijalankan di VPS, menyamakan kode dengan `main`
- `deploy/vps-update.sh`: langkah update yang sama seperti deploy manual

---

## Urutan pengerjaan

| # | Di mana | Langkah |
|---|---|---|
| 1 | GitHub | ✅ Repo private |
| 2 | Laptop | Push kode ke branch baru, buat Pull Request, tunggu cek hijau, lalu merge |
| 3 | VPS | Backup |
| 4 | VPS | Deploy Key (VPS boleh membaca repo) |
| 5 | VPS | Ubah folder aplikasi jadi folder git |
| 6 | VPS | Kunci SSH untuk GitHub Actions |
| 7 | GitHub | Isi Secrets dan nyalakan saklar |
| 8 | GitHub | Deploy pertama (manual), lalu cek |

Kerjakan **berurutan**. Langkah 5 baru boleh setelah langkah 2 selesai di-merge.

---

## Langkah 3: Backup (VPS)

Masuk ke terminal VPS di Hostinger, lalu:

```bash
cd /var/www/superappsBCI
bash deploy/backup-db.sh
tar czf /root/sebelum-git-$(date +%F).tgz .env data backups
ls -lh /root/sebelum-git-*.tgz
```
✔ Harus muncul file `.tgz` berisi `.env`, foto, dan backup database.

Pastikan git terpasang:
```bash
git --version || apt install -y git
```

---

## Langkah 4: Deploy Key, VPS → GitHub, hanya-baca (VPS)

**4a. Buat kunci**
```bash
ssh-keygen -t ed25519 -f /root/.ssh/github_superapps -N "" -C "vps-superapps"
cat /root/.ssh/github_superapps.pub
```
Salin satu baris yang diawali `ssh-ed25519 ...`.

**4b. Tempel di GitHub:** buka repo, lalu *Settings → Deploy keys → Add deploy key*.
- Title: `VPS Hostinger`
- Key: tempel baris tadi
- **Allow write access: JANGAN dicentang**
- Klik *Add key*

**4c. Suruh git memakai kunci ini**
```bash
cat >> /root/.ssh/config <<'EOF'
Host github.com
  IdentityFile /root/.ssh/github_superapps
  IdentitiesOnly yes
EOF
chmod 600 /root/.ssh/config
ssh -T git@github.com
```
Saat pertama kali, akan muncul pertanyaan *"Are you sure you want to continue connecting?"*. Cocokkan dulu fingerprint-nya dengan yang tertulis di halaman resmi GitHub (docs.github.com → "GitHub's SSH key fingerprints"). Untuk ed25519 nilainya `SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU`. Kalau cocok, ketik `yes`.

✔ Berhasil kalau muncul: `Hi <nama-repo>! You've successfully authenticated, but GitHub does not provide shell access.`

---

## Langkah 5: Ubah folder aplikasi jadi folder git (VPS)

Ganti `ORG/REPO` dengan alamat repo Anda (lihat tombol hijau *Code → SSH* di GitHub).

```bash
cd /var/www/superappsBCI
git init -b main
git remote add origin git@github.com:ORG/REPO.git
git fetch origin main
git checkout -f -B main origin/main
```

Cek hasilnya:
```bash
git status --short          # sebaiknya kosong atau hanya sedikit file
ls -la .env data backups     # ketiganya HARUS masih ada
git log -1 --oneline         # commit terakhir dari GitHub
```

Langkah ini **tidak** mematikan website. Aplikasi yang sedang berjalan baru berganti saat deploy di langkah 8.
Kalau ada yang salah: `tar xzf /root/sebelum-git-*.tgz -C /var/www/superappsBCI`.

---

## Langkah 6: Kunci SSH untuk GitHub Actions, GitHub → VPS

Repo ini milik akun pribadi **Dhikoy**, dan hanya pemilik repo yang bisa mengisi Secrets. Karena itu kuncinya dibuat di laptop Dhikoy: kunci privat langsung masuk ke Secret GitHub dan tidak pernah dikirim ke siapa pun.

**6a. Dhikoy: buat kunci (PowerShell di laptop Dhikoy)**
```powershell
ssh-keygen -t ed25519 -f $HOME\gh-actions-superapps -C github-actions
```
Saat ditanya passphrase, tekan Enter dua kali (dikosongkan).

**6b. Dhikoy: kirim kunci PUBLIK ke yang memegang VPS**
```powershell
Get-Content $HOME\gh-actions-superapps.pub
```
Satu baris `ssh-ed25519 ... github-actions`. Kunci publik aman dikirim lewat chat.

**6c. Pemegang VPS: pasang kunci publik dengan batasan "hanya boleh menjalankan skrip deploy"**
```bash
read -p "Tempel kunci publik dari Dhikoy lalu Enter: " PUBKEY
echo "command=\"bash /var/www/superappsBCI/deploy/github-deploy.sh\",restrict $PUBKEY" >> /root/.ssh/authorized_keys
tail -1 /root/.ssh/authorized_keys
```
✔ Baris terakhir harus diawali `command="bash /var/www/superappsBCI/deploy/github-deploy.sh",restrict ssh-ed25519 ...`

**6d. Dhikoy: salin kunci PRIVAT ke clipboard** (untuk Secret `VPS_SSH_KEY` di langkah 7)
```powershell
Get-Content $HOME\gh-actions-superapps -Raw | Set-Clipboard
```
Setelah Secret tersimpan, hapus file kuncinya dari laptop: `Remove-Item $HOME\gh-actions-superapps, $HOME\gh-actions-superapps.pub`

> Kunci privat ini setara kunci pintu. Jangan tempel di chat, email, atau dokumen mana pun selain kolom Secret GitHub.

---

## Langkah 7: Secrets dan saklar (GitHub)

Buka repo, lalu *Settings → Secrets and variables → Actions*.

**Tab Secrets**, *New repository secret*, isi tiga buah:

| Name | Isi |
|---|---|
| `VPS_HOST` | `31.97.187.110` |
| `VPS_SSH_KEY` | Hasil langkah 6d (tempel dari clipboard, seluruh blok BEGIN…END) |
| `VPS_KNOWN_HOSTS` | `31.97.187.110 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOQ4QiyAsRbhpnbQHJ2KqqzUwiPCPfwCnrdsxjWHcOBH` |

**Tab Variables**, *New repository variable*:

| Name | Isi |
|---|---|
| `DEPLOY_ENABLED` | `true` |

Isi `DEPLOY_ENABLED` **paling akhir**, setelah langkah 5 dan 6c di VPS selesai.

Disarankan juga melindungi branch: *Settings → Branches → Add branch ruleset* untuk `main`. Aktifkan "Require a pull request before merging" dan "Require status checks to pass", lalu pilih **Tes & build**.

---

## Langkah 8: Deploy pertama (GitHub)

1. Buka tab *Actions*, pilih *Cek & Deploy*, klik *Run workflow*, pilih branch `main`, lalu *Run*.
2. Tunggu job **Tes & build** (±5 menit) dan **Deploy ke VPS** (±5–15 menit).
3. Buka log *Deploy ke VPS*. Di akhir harus ada `HTTP /api/health → 200` dan `SUKSES`.
4. Cek di VPS:
```bash
pm2 status
tail -20 /var/log/superappsBCI-deploy.log
```

Mulai sekarang, setiap merge ke `main` = deploy otomatis.

---

## Sehari-hari

| Situasi | Yang dilakukan |
|---|---|
| Update fitur | Kerjakan di branch, buat Pull Request, tunggu cek hijau, lalu merge ke `main` |
| Hentikan deploy otomatis sementara | Variable `DEPLOY_ENABLED` diganti `false` |
| Deploy ulang tanpa ubah kode | *Actions → Cek & Deploy → Run workflow* |
| Deploy terakhir merusak | Di GitHub, *Revert* PR-nya, lalu merge. Versi lama otomatis ter-deploy. Kalau migrasi database ikut berubah, pulihkan juga backup database (lihat `CATATAN-PENTING-VPS.md`) |
| Lihat riwayat deploy | VPS: `tail -50 /var/log/superappsBCI-deploy.log`, atau GitHub: tab *Actions* |

⛔ Setelah beralih ke GitHub, **jangan pakai lagi `deploy/deploy-from-windows.ps1`**. Skrip itu menimpa folder dengan tar dari laptop dan membuat isi server berbeda dari GitHub.
⛔ Jangan mengedit kode langsung di VPS. Perubahan itu akan hilang saat deploy berikutnya. Semua perubahan lewat GitHub.
