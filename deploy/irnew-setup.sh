#!/bin/bash
# One-shot native deploy of jughd on irnew (no Docker: nftables forward policy is drop).
# Idempotent: safe to re-run. Never reloads /etc/nftables.conf (it starts with `flush ruleset`).
set -euo pipefail
DOMAIN=jughd.vanafast.com
HTTPS_PORT=2087
NODE_VER=v22.22.1
export DEBIAN_FRONTEND=noninteractive

if [ -f /tmp/jughd-deploy.tgz ]; then
  echo "== unpack new code"
  mkdir -p /opt/jughd/api /opt/jughd/web
  rm -rf /opt/jughd/api/src /opt/jughd/api/prisma
  # an api-only archive keeps the deployed web app (grep without -q: no SIGPIPE under pipefail)
  if tar -tzf /tmp/jughd-deploy.tgz | grep '^web/dist/' >/dev/null; then rm -rf /opt/jughd/web/dist; fi
  tar -xzf /tmp/jughd-deploy.tgz -C /opt/jughd
  rm -f /tmp/jughd-deploy.tgz
fi

echo "== firewall: open 80 (ACME + redirect) and $HTTPS_PORT (HTTPS via Cloudflare)"
if ! grep -q "# jughd" /etc/nftables.conf; then
  cp /etc/nftables.conf /etc/nftables.conf.bak-jughd
  sed -i "/meta nfproto ipv6 meta l4proto { tcp, udp } th dport { 443, 8443/a\\    tcp dport { 80, $HTTPS_PORT } accept  # jughd web app via Cloudflare" /etc/nftables.conf
  grep -q "# jughd" /etc/nftables.conf || { echo "sed anchor not found"; exit 1; }
  nft -c -f /etc/nftables.conf || { cp /etc/nftables.conf.bak-jughd /etc/nftables.conf; echo "nft check failed, restored"; exit 1; }
fi
nft list chain inet filter input | grep -q "dport { 80, $HTTPS_PORT }" || nft add rule inet filter input tcp dport "{ 80, $HTTPS_PORT }" accept

echo "== packages"
if ! command -v caddy >/dev/null || ! command -v psql >/dev/null; then
  apt-get update -qq
  apt-get install -y -qq caddy postgresql >/dev/null
fi

echo "== node $NODE_VER"
if ! /usr/local/bin/node -v 2>/dev/null | grep -qx "$NODE_VER"; then
  cd /tmp
  curl -fsSLO "https://nodejs.org/dist/$NODE_VER/node-$NODE_VER-linux-x64.tar.xz"
  curl -fsSL "https://nodejs.org/dist/$NODE_VER/SHASUMS256.txt" | grep " node-$NODE_VER-linux-x64.tar.xz\$" | sha256sum -c -
  tar -xJf "node-$NODE_VER-linux-x64.tar.xz" -C /usr/local --strip-components=1 --exclude CHANGELOG.md --exclude README.md --exclude LICENSE
  rm -f "node-$NODE_VER-linux-x64.tar.xz"
fi
node -v

echo "== database (fresh)"
mkdir -p /etc/jughd
if [ ! -f /etc/jughd/api.env ]; then
  DBPW=$(openssl rand -hex 16)
  runuser -u postgres -- psql -q -v ON_ERROR_STOP=1 -c "CREATE ROLE jughd LOGIN PASSWORD '$DBPW'" -c "CREATE DATABASE jughd OWNER jughd"
  umask 027
  cat > /etc/jughd/api.env <<EOF
DATABASE_URL=postgresql://jughd:$DBPW@127.0.0.1:5432/jughd?schema=public
SESSION_SECRET=$(openssl rand -hex 32)
NODE_ENV=production
PORT=3000
FREE_MONTHLY_SECONDS=43200
EOF
  umask 022
fi
# admin accounts send engine diagnostics (numbers only) to DIAG_DIR (systemd StateDirectory)
grep -q '^ADMIN_USERNAMES=' /etc/jughd/api.env || echo 'ADMIN_USERNAMES=admin' >> /etc/jughd/api.env
grep -q '^DIAG_DIR=' /etc/jughd/api.env || echo 'DIAG_DIR=/var/lib/jughd/diag' >> /etc/jughd/api.env
chown root:jughd /etc/jughd/api.env
chmod 640 /etc/jughd/api.env

echo "== api build"
chown -R jughd:jughd /opt/jughd
cd /opt/jughd/api
# reinstall only when the lockfile changed (npm ci wipes node_modules first; a flaky mirror would leave the API without deps)
if ! cmp -s package-lock.json node_modules/.deployed-lock; then
  runuser -u jughd -- npm ci --no-audit --no-fund --loglevel=error
  runuser -u jughd -- cp package-lock.json node_modules/.deployed-lock
fi
runuser -u jughd -- npx prisma generate >/dev/null
runuser -u jughd -- npm run build >/dev/null
set -a; . /etc/jughd/api.env; set +a
runuser -u jughd -- env DATABASE_URL="$DATABASE_URL" npx prisma migrate deploy

echo "== api service"
cat > /etc/systemd/system/jughd-api.service <<EOF
[Unit]
Description=jughd API
After=network.target postgresql.service
Requires=postgresql.service

[Service]
User=jughd
WorkingDirectory=/opt/jughd/api
EnvironmentFile=/etc/jughd/api.env
ExecStart=/usr/local/bin/node dist/index.js
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
ProtectHome=true
PrivateTmp=true
StateDirectory=jughd

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable -q jughd-api
systemctl restart jughd-api

echo "== caddy"
cat > /etc/caddy/Caddyfile <<EOF
{
	# 443 belongs to backpack: HTTPS listens here; Cloudflare reaches it via :$HTTPS_PORT or an Origin Rule
	https_port $HTTPS_PORT
}

# port 80: Let's Encrypt HTTP-01 challenges (handled before routes), everything else to bare HTTPS:
# the Cloudflare Origin Rule (host + ssl → port $HTTPS_PORT) carries 443, which many VPNs allow when
# other ports are blocked. Without that rule, or with the record DNS-only, bare 443 is backpack (525).
http://$DOMAIN {
	redir https://$DOMAIN{uri} 308
}

$DOMAIN {
	encode gzip
	# MediaPipe wasm + models (~45 MB): let browsers keep them for a week
	@vision path /models/* /mediapipe-wasm/*
	header @vision Cache-Control "public, max-age=604800"
	handle /api/* {
		reverse_proxy 127.0.0.1:3000
	}
	handle {
		root * /opt/jughd/web/dist
		try_files {path} /index.html
		file_server
	}
}
EOF
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile 2>&1 | tail -1
systemctl enable -q caddy
systemctl restart caddy
sleep 3
systemctl is-active jughd-api caddy postgresql
curl -s -m 5 http://127.0.0.1:3000/api/v1/stats/global -o /dev/null -w "api local: %{http_code}\n" || true
