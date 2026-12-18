#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 24.04 server (Azure B1s or any x86_64 VM) for Quorum.
# Run as root:  sudo bash setup.sh quorum.duckdns.org
# Installs swap, Node 24, Caddy and fnn; creates the hub key; installs the services.
# It does not start the hub: deploy.sh funds it first.
set -euo pipefail

DOMAIN="${1:?usage: setup.sh <domain>}"
FNN_VERSION="v0.10.1"
APP=/opt/quorum
ETC=/etc/quorum

echo "== swap (the B1s has 1 GB of RAM)"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo "/swapfile none swap sw 0 0" >> /etc/fstab
fi

echo "== packages"
apt-get update -y
apt-get install -y curl ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https openssl
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 24 ]; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi
if ! command -v caddy >/dev/null; then
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi

echo "== user and folders"
id quorum >/dev/null 2>&1 || useradd --system --create-home --home-dir "$APP" --shell /usr/sbin/nologin quorum
mkdir -p "$APP"/{bin,hub/ckb,server,web,data} "$ETC"
chmod 750 "$ETC"

echo "== fnn $FNN_VERSION"
if [ ! -x "$APP/bin/fnn" ]; then
  tmp=$(mktemp -d)
  curl -fsSL "https://github.com/nervosnetwork/fiber/releases/download/$FNN_VERSION/fnn_$FNN_VERSION-x86_64-linux-portable.tar.gz" | tar -xz -C "$tmp"
  install -m 755 "$(find "$tmp" -name fnn -type f | head -1)" "$APP/bin/fnn"
  cp "$(find "$tmp" -path '*testnet/config.yml' | head -1)" "$APP/hub/config.base.yml"
  rm -rf "$tmp"
fi

echo "== hub config: P2P on localhost only, reached by browsers through Caddy (wss)"
sed -e 's#"/ip4/0.0.0.0/tcp/8228"#"/ip4/127.0.0.1/tcp/8228"#' \
    -e 's#announce_listening_addr: true#announce_listening_addr: false#' \
    "$APP/hub/config.base.yml" > "$APP/hub/config.yml"

echo "== hub key (generated once, never leaves this server)"
if [ ! -f "$APP/hub/ckb/key" ]; then
  openssl rand -hex 32 > "$APP/hub/ckb/key"
  chmod 600 "$APP/hub/ckb/key"
  # fnn encrypts the key file in place on first start with this password.
  echo "FIBER_SECRET_KEY_PASSWORD=$(openssl rand -hex 24)" > "$ETC/hub.env"
  chmod 600 "$ETC/hub.env"
fi
chown -R quorum:quorum "$APP"

echo "== services"
cp "$(dirname "$0")"/systemd/*.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable quorum-hub quorum-server quorum-web >/dev/null

echo "== caddy for $DOMAIN"
sed "s#{DOMAIN}#$DOMAIN#" "$(dirname "$0")/Caddyfile" > /etc/caddy/Caddyfile
systemctl reload caddy || systemctl restart caddy

echo "Setup done. Next, from your PC: deploy/deploy.sh <user>@<server-ip> $DOMAIN"
