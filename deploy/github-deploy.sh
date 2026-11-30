#!/usr/bin/env bash
# Dipanggil GitHub Actions lewat SSH (kunci dibatasi ke skrip ini di authorized_keys).
# Menyamakan kode dengan branch main, lalu menjalankan deploy/vps-update.sh.
# Manual: bash /var/www/superappsBCI/deploy/github-deploy.sh
set -euo pipefail

APP="/var/www/superappsBCI"
BRANCH="main"
LOG="/var/log/superappsBCI-deploy.log"

# Dibungkus fungsi: bash membaca seluruh isi dulu, jadi aman walau file ini ikut diperbarui git di tengah jalan
main() {
  cd "$APP"

  # Satu deploy pada satu waktu
  exec 9>/var/lock/superappsBCI-deploy.lock
  if ! flock -n 9; then
    echo "Deploy lain sedang berjalan — batal."
    exit 1
  fi

  echo "==> $(date '+%F %T') deploy dimulai"

  # Kebalikan tar: hanya file yang dilacak git yang diganti.
  # .env, data/, backups/, node_modules/, .next/ tidak disentuh (tidak ada di repo). Jangan pakai git clean.
  git fetch --prune origin "$BRANCH"
  git checkout -f -B "$BRANCH" "origin/$BRANCH"
  echo "==> Kode: $(git log -1 --format='%h %s')"

  bash deploy/vps-update.sh

  echo "==> $(date '+%F %T') deploy selesai"
}

main "$@" 2>&1 | tee -a "$LOG"
exit "${PIPESTATUS[0]}"
