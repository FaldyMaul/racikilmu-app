#!/usr/bin/env bash
# One-time setup of RacikIlmu on an Oracle Cloud Always Free VM (Ubuntu 22.04 or 24.04; Arm or x86).
# On the VM run:
#   curl -fsSL https://raw.githubusercontent.com/FaldyMaul/racikilmu-app/main/deploy/oracle/setup.sh | sudo bash
# Re-run it to change the keys:  ... | sudo bash -s -- --reconfigure
#
# What it does: installs Docker, opens ports 80/443 on the VM's own firewall, gets the code, asks for the keys
# (typed into this terminal, stored only in /opt/racikilmu/app.env, readable by root only), starts the app with
# HTTPS, and checks GitHub main every 5 minutes for updates.
set -euo pipefail

REPO="${REPO:-https://github.com/FaldyMaul/racikilmu-app.git}"
BASE=/opt/racikilmu
APP="$BASE/app"
RECONFIGURE=0; [ "${1:-}" = "--reconfigure" ] && RECONFIGURE=1

[ "$(id -u)" = 0 ] || { echo "Please run with sudo."; exit 1; }
[ -r /dev/tty ] || { echo "This script asks questions: run it in an SSH terminal."; exit 1; }

ask()        { local v; read -r -p "$2${3:+ [$3]}: " v </dev/tty; printf -v "$1" '%s' "${v:-${3:-}}"; }
ask_secret() { local v; read -r -s -p "$2: " v </dev/tty; echo >/dev/tty; printf -v "$1" '%s' "$v"; }
check_value() { case "$2" in *"'"*|*$'\n'*) echo "$1 cannot contain a single quote ('). Please run again." >&2; exit 1;; esac; }

echo "== 1/6 Docker and git"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git curl ca-certificates cron >/dev/null
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh
systemctl enable --now docker >/dev/null

echo "== 2/6 Open ports 80 and 443 on the VM's firewall"
for p in 80 443; do
  iptables -C INPUT -p tcp --dport "$p" -j ACCEPT 2>/dev/null || iptables -I INPUT 1 -p tcp --dport "$p" -j ACCEPT
done
if command -v netfilter-persistent >/dev/null; then netfilter-persistent save >/dev/null 2>&1 || true; fi

echo "== 3/6 Code from GitHub"
if [ -d "$APP/.git" ]; then git -C "$APP" pull -q --ff-only; else git clone -q "$REPO" "$APP"; fi
chmod +x "$APP/deploy/oracle/"*.sh
mkdir -p "$BASE/data"; chown -R 1000:1000 "$BASE/data"   # the app runs as uid 1000 inside the container

echo "== 4/6 Keys and address"
if [ -f "$BASE/app.env" ] && [ "$RECONFIGURE" = 0 ]; then
  echo "Keeping the keys in $BASE/app.env (run with --reconfigure to change them)."
else
  echo "Type or paste each value, then press Enter. Hidden values do not show while you type."
  ask_secret FAL_KEY "fal.ai key (FAL_KEY)"
  [ -n "$FAL_KEY" ] || { echo "FAL_KEY is required."; exit 1; }
  ask_secret PASS "Test password for the sign-in page (RACIKILMU_ACCESS_PASSWORD)"
  [ -n "$PASS" ] || { echo "A password is required: without it anyone with the link can spend your fal credit."; exit 1; }
  ask PRICE_VOICE "Voice price per 1,000 characters in USD (optional, Enter to skip)" ""
  ask PRICE_IMAGE "Price per AI picture in USD (optional, Enter to skip)" ""
  ask USE_R2 "Use the Cloudflare R2 bucket too (brings back the Render courses and presenter clips, keeps a backup)? y/n" "y"
  for v in FAL_KEY PASS PRICE_VOICE PRICE_IMAGE; do check_value "$v" "${!v}"; done
  umask 077
  {
    echo "# RacikIlmu keys (root only). Never copy this file into the repo."
    echo "FAL_KEY='$FAL_KEY'"
    echo "RACIKILMU_ACCESS_PASSWORD='$PASS'"
    [ -n "$PRICE_VOICE" ] && echo "RACIKILMU_PRICE_VOICE_PER_1K_CHARS='$PRICE_VOICE'"
    [ -n "$PRICE_IMAGE" ] && echo "RACIKILMU_PRICE_IMAGE='$PRICE_IMAGE'"
    if [ "$USE_R2" = "y" ] || [ "$USE_R2" = "Y" ]; then
      ask S3_BUCKET "R2 bucket name" "racikilmu-courses"
      ask S3_ENDPOINT "R2 endpoint (https://<account-id>.r2.cloudflarestorage.com, ending at .com)" ""
      ask S3_KEY "R2 Access Key ID" ""
      ask_secret S3_SECRET "R2 Secret Access Key"
      for v in S3_BUCKET S3_ENDPOINT S3_KEY S3_SECRET; do check_value "$v" "${!v}"; done
      echo "RACIKILMU_S3_BUCKET='$S3_BUCKET'"
      echo "RACIKILMU_S3_ENDPOINT='${S3_ENDPOINT%/}'"
      echo "RACIKILMU_S3_ACCESS_KEY_ID='$S3_KEY'"
      echo "RACIKILMU_S3_SECRET_ACCESS_KEY='$S3_SECRET'"
      echo "RACIKILMU_S3_REGION='auto'"
    fi
  } > "$BASE/app.env"
  chmod 600 "$BASE/app.env"
  umask 022

  IP="$(curl -fsS4 --max-time 10 https://ifconfig.me 2>/dev/null || curl -fsS4 --max-time 10 https://api.ipify.org 2>/dev/null || true)"
  DEFAULT_SITE=""; [ -n "$IP" ] && DEFAULT_SITE="racikilmu.${IP//./-}.sslip.io"
  ask SITE "Web address for the app (free sslip.io address, or your own domain pointing to this VM)" "$DEFAULT_SITE"
  [ -n "$SITE" ] || { echo "An address is required."; exit 1; }
  echo "SITE_ADDRESS=$SITE" > "$BASE/site.env"
fi

echo "== 5/6 Build and start (the first build takes about 5-10 minutes)"
docker compose -f "$APP/deploy/oracle/docker-compose.yml" up -d --build

echo "== 6/6 Updates from GitHub main every 5 minutes"
echo "*/5 * * * * root $APP/deploy/oracle/update.sh >> /var/log/racikilmu-update.log 2>&1" > /etc/cron.d/racikilmu-update
chmod 644 /etc/cron.d/racikilmu-update
systemctl enable --now cron >/dev/null 2>&1 || true

SITE="$(sed -n 's/^SITE_ADDRESS=//p' "$BASE/site.env")"
echo
echo "Done. Open https://$SITE (the HTTPS certificate can take a minute the first time)."
echo "App log:     sudo docker compose -f $APP/deploy/oracle/docker-compose.yml logs -f app"
echo "Update log:  sudo tail -f /var/log/racikilmu-update.log"
