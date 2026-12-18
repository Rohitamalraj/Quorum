#!/usr/bin/env bash
# Build Quorum on this PC and deploy it to a server prepared with setup.sh.
# Run from the repository root in Git Bash:  deploy/deploy.sh azureuser@20.1.2.3 quorum.duckdns.org
# First run: also writes the server's environment and funds and starts the hub.
set -euo pipefail

TARGET="${1:?usage: deploy.sh <user@host> <domain>}"
DOMAIN="${2:?usage: deploy.sh <user@host> <domain>}"
HUB_FUND_CKB="${HUB_FUND_CKB:-10000}"
# Optional: SSH_KEY=~/.ssh/quorum_azure picks the key; otherwise ssh's defaults or agent apply.
SSH_OPTS=(${SSH_KEY:+-i "$SSH_KEY"})
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$(mktemp -d)"

echo "== build web (standalone)"
(cd "$ROOT/web" && npx next build)
mkdir -p "$OUT/web"
cp -r "$ROOT/web/.next/standalone/." "$OUT/web/"
mkdir -p "$OUT/web/.next" && cp -r "$ROOT/web/.next/static" "$OUT/web/.next/static"
cp -r "$ROOT/web/public" "$OUT/web/public"

echo "== package server (no node_modules, databases or secrets)"
mkdir -p "$OUT/server"
cp -r "$ROOT/server/src" "$ROOT/server/scripts" "$ROOT/server/package.json" "$ROOT/server/package-lock.json" "$OUT/server/"

tar -czf "$OUT/quorum.tgz" -C "$OUT" web server
echo "== upload $(du -h "$OUT/quorum.tgz" | cut -f1)"
scp -q "${SSH_OPTS[@]}" "$OUT/quorum.tgz" "$TARGET:/tmp/quorum.tgz"

# The sponsor key goes over SSH stdin, never on a command line.
if ! ssh "${SSH_OPTS[@]}" "$TARGET" "sudo test -f /etc/quorum/server.env"; then
  echo "== first deploy: writing /etc/quorum/server.env"
  SPONSOR_KEY="$(grep '^SPONSOR_KEY=' "$ROOT/server/.env" | cut -d= -f2-)"
  [ -n "$SPONSOR_KEY" ] || { echo "SPONSOR_KEY missing from server/.env"; exit 1; }
  printf 'SPONSOR_KEY=%s\nDB_PATH=/opt/quorum/data/quorum.db\nHUB_PUBLIC_HOST=%s\nPORT=8787\n' "$SPONSOR_KEY" "$DOMAIN" |
    ssh "${SSH_OPTS[@]}" "$TARGET" "sudo tee /etc/quorum/server.env >/dev/null && sudo chmod 600 /etc/quorum/server.env"
fi

ssh "${SSH_OPTS[@]}" "$TARGET" "HUB_FUND_CKB=$HUB_FUND_CKB sudo -E bash -s" <<'REMOTE'
set -euo pipefail
APP=/opt/quorum
rm -rf "$APP/web.new" "$APP/server.new" && mkdir -p /tmp/q && tar -xzf /tmp/quorum.tgz -C /tmp/q
mv /tmp/q/web "$APP/web.new" && mv /tmp/q/server "$APP/server.new" && rm -rf /tmp/q /tmp/quorum.tgz
(cd "$APP/server.new" && npm ci --omit=dev --no-audit --no-fund --loglevel=error)
rm -rf "$APP/web" "$APP/server" && mv "$APP/web.new" "$APP/web" && mv "$APP/server.new" "$APP/server"
chown -R quorum:quorum "$APP"

# First start: the hub key is still plain hex. Fund it, then let fnn encrypt it.
if grep -qE '^[0-9a-fA-F]{64}$' "$APP/hub/ckb/key" 2>/dev/null; then
  echo "== funding hub with $HUB_FUND_CKB CKB from the sponsor"
  (cd "$APP/server" && node --env-file=/etc/quorum/server.env scripts/fund-hub.ts "$APP/hub/ckb/key" "$HUB_FUND_CKB")
fi

systemctl restart quorum-hub
sleep 5
systemctl restart quorum-server quorum-web
sleep 3
systemctl --no-pager --lines=0 status quorum-hub quorum-server quorum-web | grep -E "●|Active:"
REMOTE

rm -rf "$OUT"
echo "Deployed: https://$DOMAIN"
