#!/usr/bin/env bash
# Kirim salinan TERENKRIPSI (database terbaru + foto data/ + .env) ke Google Drive lewat rclone.
# Dipanggil otomatis oleh deploy/backup-db.sh. Pasang sekali dulu: bash deploy/setup-backup-offsite.sh
# Manual: bash deploy/backup-offsite.sh
set -euo pipefail
umask 077 # arsip berisi .env — hanya root yang boleh membaca

APP="${APP_DIR:-/var/www/superappsBCI}"
REMOTE="${OFFSITE_REMOTE:-superapps-crypt:}"
STATE_DIR="${STATE_DIR:-/var/lib/superappsBCI}"
KEEP_DAILY_DAYS=30
KEEP_MONTHLY_DAYS=365

if ! command -v rclone >/dev/null 2>&1 || ! rclone listremotes 2>/dev/null | grep -qx "$REMOTE"; then
  echo "Backup offsite belum dipasang — dilewati (pasang: bash deploy/setup-backup-offsite.sh)"
  exit 0
fi

cd "$APP"
mkdir -p "$STATE_DIR"
exec 8>"$STATE_DIR/offsite-backup.lock"
flock -n 8 || { echo "Backup offsite lain sedang berjalan — batal"; exit 1; }

latest_db=$(ls -1t backups/superapps_*.db.gz 2>/dev/null | head -1 || true)
[ -n "$latest_db" ] || { echo "ERROR: belum ada backup database lokal di backups/"; exit 1; }

items=("$latest_db")
[ -f .env ] && items+=(.env)
[ -d data ] && items+=(data)

STAMP=$(TZ=Asia/Jakarta date +%Y%m%d_%H%M%S)
NAME="superapps_${STAMP}.tar"
ARCHIVE="$(mktemp -d)/$NAME"
trap 'rm -rf "$(dirname "$ARCHIVE")"' EXIT

# Database sudah gzip & foto sudah terkompresi — tidak perlu dikompres lagi
tar cf "$ARCHIVE" "${items[@]}"

rclone copyto "$ARCHIVE" "${REMOTE}daily/$NAME"

# Satu salinan per bulan, disimpan lebih lama (untuk kerusakan yang baru ketahuan berminggu-minggu kemudian)
month=$(TZ=Asia/Jakarta date +%Y%m)
existing=$(rclone lsf "${REMOTE}monthly/" 2>/dev/null || true)
if ! grep -q "^superapps_${month}" <<<"$existing"; then
  rclone copyto "$ARCHIVE" "${REMOTE}monthly/$NAME"
  echo "Salinan bulanan: monthly/$NAME"
fi

rclone delete "${REMOTE}daily/" --min-age "${KEEP_DAILY_DAYS}d"
rclone delete "${REMOTE}monthly/" --min-age "${KEEP_MONTHLY_DAYS}d"

touch "$STATE_DIR/offsite-backup.ok" # dipantau cron-uptime.sh
echo "Backup offsite OK: daily/$NAME ($(du -h "$ARCHIVE" | cut -f1)) — isi: ${items[*]}"
