#!/usr/bin/env bash
# Pasang backup ke Google Drive — jalankan SEKALI di VPS sebagai root.
# Panduan lengkap: docs/PANDUAN-BACKUP-GDRIVE.md
set -euo pipefail

APP="${APP_DIR:-/var/www/superappsBCI}"
FOLDER="SuperApps-Backup"

if ! command -v rclone >/dev/null 2>&1; then
  echo "==> Memasang rclone..."
  apt-get update -qq && apt-get install -y rclone
fi
echo "==> $(rclone version | head -1)"

if rclone listremotes | grep -qx "superapps-crypt:"; then
  echo "Backup Google Drive sudah terpasang."
  echo "Pasang ulang dari awal: rclone config delete superapps-crypt && rclone config delete gdrive"
  exit 0
fi

echo
echo "Tempel kode dari laptop (hasil 'rclone authorize'), lalu tekan Enter:"
read -r INPUT
INPUT=$(printf '%s' "$INPUT" | tr -d '[:space:]')

# rclone authorize mengeluarkan token JSON langsung, atau versi base64 berisi {"token": ...}
if [[ "$INPUT" == \{* ]]; then
  TOKEN="$INPUT"
else
  TOKEN=$(node -e '
    const j = JSON.parse(Buffer.from(process.argv[1], "base64url").toString());
    process.stdout.write(typeof j.token === "string" ? j.token : JSON.stringify(j.token ?? j));
  ' "$INPUT" 2>/dev/null || true)
fi
case "$TOKEN" in
  *access_token*) ;;
  *) echo "ERROR: kode tidak dikenali. Salin ulang SEMUA teks di antara '--->' dan '<---End paste'."; exit 1 ;;
esac

echo "==> Menghubungkan Google Drive (akses hanya ke file buatan rclone)..."
rclone config create gdrive drive scope=drive.file token="$TOKEN" --non-interactive >/dev/null
rclone mkdir "gdrive:$FOLDER"
rclone lsd gdrive: | grep -q " $FOLDER$" || { echo "ERROR: gagal membuat folder $FOLDER di Google Drive"; exit 1; }

if [ "${1:-}" = "--pulihkan" ]; then
  # Server baru: pakai kunci lama supaya backup yang sudah ada bisa dibuka. Tidak menjalankan backup.
  read -r -s -p "password lama  : " PASS1; echo
  read -r -s -p "password2 lama : " PASS2; echo
  rclone config create superapps-crypt crypt remote="gdrive:$FOLDER" \
    password="$PASS1" password2="$PASS2" --obscure --non-interactive >/dev/null
  chmod 600 "$(rclone config file | tail -1)"
  echo "==> Backup yang tersedia (nama terbaca = kunci benar):"
  rclone lsl superapps-crypt:daily/
  exit 0
fi

echo "==> Membuat kunci enkripsi..."
PASS1=$(openssl rand -base64 24)
PASS2=$(openssl rand -base64 24)
rclone config create superapps-crypt crypt remote="gdrive:$FOLDER" \
  password="$PASS1" password2="$PASS2" --obscure --non-interactive >/dev/null
chmod 600 "$(rclone config file | tail -1)"

cat <<EOF

=====================  SIMPAN SEKARANG  =====================
Kunci untuk membuka backup. TANPA kunci ini, backup di Google
Drive TIDAK BISA dibuka kalau server ini hilang.
Simpan di password manager / brankas kantor, BUKAN di server ini.

  password  : $PASS1
  password2 : $PASS2
  folder    : $FOLDER  (Google Drive)
==============================================================

EOF
read -r -p "Ketik SUDAH setelah kunci disimpan: " ok
[ "$ok" = "SUDAH" ] || echo "(Dilanjutkan — segera simpan kunci di atas!)"
clear 2>/dev/null || true # kunci tidak tertinggal di layar

echo "==> Backup pertama (1-3 menit)..."
bash "$APP/deploy/backup-db.sh"
echo
echo "==> Isi Google Drive (terenkripsi):"
rclone lsl superapps-crypt:daily/
echo
echo "SELESAI. Backup otomatis berjalan setiap pukul 02:00 bersama backup lokal."
