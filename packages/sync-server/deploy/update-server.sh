#!/usr/bin/env bash
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/osamamer/nuclear.git}"
INSTALL_DIR="${INSTALL_DIR:-/opt/nuclear-sync}"

if [ -d "$INSTALL_DIR/.git" ]; then
  git -C "$INSTALL_DIR" pull --ff-only --quiet
else
  git clone --quiet --depth 1 --filter=blob:none --sparse "$REPO_URL" "$INSTALL_DIR"
  git -C "$INSTALL_DIR" sparse-checkout set packages/sync-server
fi

cd "$INSTALL_DIR/packages/sync-server/deploy"
docker compose up -d --build
docker compose ps
