#!/usr/bin/env bash
# Update the VM from GitHub main and rebuild, only when main changed.
# setup.sh runs this every 5 minutes (cron), so a push to main reaches the VM like Render's auto-deploy.
# It waits while a video is being made (ffmpeg or the slide browser is running), so a push never kills a render.
# Run by hand:  sudo /opt/racikilmu/app/deploy/oracle/update.sh [--force]
set -euo pipefail
APP=/opt/racikilmu/app
COMPOSE=(docker compose -f "$APP/deploy/oracle/docker-compose.yml")

exec 9>/var/lock/racikilmu-update.lock
flock -n 9 || exit 0

cd "$APP"
git fetch -q origin main
if [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] && [ "${1:-}" != "--force" ]; then exit 0; fi

if "${COMPOSE[@]}" top app 2>/dev/null | grep -qE 'ffmpeg|chromium'; then
  echo "$(date -Is) update waiting: a video is being made"
  exit 0
fi

echo "$(date -Is) updating $(git rev-parse --short HEAD) -> $(git rev-parse --short origin/main)"
git merge -q --ff-only origin/main
"${COMPOSE[@]}" up -d --build
docker image prune -f >/dev/null
echo "$(date -Is) running $(git rev-parse --short HEAD)"
