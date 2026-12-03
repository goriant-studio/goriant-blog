#!/usr/bin/env bash
# Deploy goriant-api to the "star" server (ssh alias). Run from repo root: bash server/deploy/deploy.sh
# First-time setup (service user, DB, /etc/goriant-api.env) was done manually — see server/README.md.
set -euo pipefail
HOST="${HOST:-star}"
cd "$(dirname "$0")/.."

tar czf - package.json package-lock.json src deploy | ssh "$HOST" 'set -e
  cd /opt/goriant-api
  find . -mindepth 1 -maxdepth 1 ! -name node_modules -exec rm -rf {} +
  tar xzf -
  chown -R goriantapi:goriantapi /opt/goriant-api
  sudo -u goriantapi npm ci --omit=dev --no-audit --no-fund --silent
  set -a; . /etc/goriant-api.env; set +a
  sudo -E -u goriantapi node src/migrate.js
  install -m 644 deploy/goriant-api.service /etc/systemd/system/goriant-api.service
  install -m 644 deploy/api.goriant.com.conf /etc/nginx/sites-available/api.goriant.com.conf
  ln -sf /etc/nginx/sites-available/api.goriant.com.conf /etc/nginx/sites-enabled/api.goriant.com.conf
  nginx -t -q && systemctl reload nginx
  systemctl daemon-reload
  systemctl enable -q goriant-api
  systemctl restart goriant-api
  sleep 2
  curl -fsS http://127.0.0.1:8795/health && echo
'
