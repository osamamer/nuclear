#!/usr/bin/env bash
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/osamamer/nuclear.git}"
INSTALL_DIR="${INSTALL_DIR:-$HOME/nuclear}"

if ! command -v docker >/dev/null 2>&1; then
  echo "Installing Docker..."
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
fi

if [ ! -f /swapfile ]; then
  echo "Adding 1 GB of swap so builds fit in the small machine's memory..."
  sudo fallocate -l 1G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile >/dev/null
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

if ! command -v git >/dev/null 2>&1; then
  sudo apt-get update -qq && sudo apt-get install -y -qq git
fi

if [ -d "$INSTALL_DIR/.git" ]; then
  echo "Updating the code..."
  git -C "$INSTALL_DIR" pull --ff-only
else
  echo "Downloading the sync server..."
  git clone --depth 1 --filter=blob:none --sparse "$REPO_URL" "$INSTALL_DIR"
  git -C "$INSTALL_DIR" sparse-checkout set packages/sync-server
fi

cd "$INSTALL_DIR/packages/sync-server/deploy"

if [ ! -f .env ]; then
  if [ -n "${DOMAIN:-}" ]; then
    domain="$DOMAIN"
  else
    ip="$(curl -fsS -H 'Metadata-Flavor: Google' \
      http://metadata.google.internal/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip \
      || curl -fsS https://api.ipify.org)"
    domain="${ip//./-}.sslip.io"
  fi
  echo "DOMAIN=$domain" > .env
fi
domain="$(sed -n 's/^DOMAIN=//p' .env)"

sudo docker compose up -d --build

echo
echo "Waiting for the server to start..."
sleep 8
echo
echo "Server address for the Nuclear apps: https://$domain"
invite="$(sudo docker logs nuclear-sync 2>&1 | sed -n 's/.*invite code: //p' | tail -1)"
if [ -n "$invite" ]; then
  echo "Invite code for your first account: $invite"
else
  echo "Accounts already exist. Make a new invite code with:"
  echo "  sudo docker exec nuclear-sync node src/main.ts invite"
fi
