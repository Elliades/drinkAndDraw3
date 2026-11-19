#!/usr/bin/env bash
# Expose prod Postgres on WSL port 15432 for remote dev machines (SSH tunnel / Tailscale).
set -euo pipefail

PORT="${POSE_DB_PROXY_PORT:-15432}"
NET="${POSE_DB_DOCKER_NETWORK:-ob87a74x8ubsbztx6wtdeiep}"
NAME="${POSE_DB_PROXY_NAME:-pose-db-proxy}"

docker rm -f "$NAME" 2>/dev/null || true
docker run -d --name "$NAME" --restart unless-stopped \
  --network "$NET" \
  -p "0.0.0.0:${PORT}:15432" \
  alpine/socat \
  "TCP-LISTEN:15432,fork,reuseaddr" "TCP:db:5432" >/dev/null

echo "db proxy container $NAME on 0.0.0.0:${PORT} -> db:5432 (network $NET)"
WSL_IP="$(hostname -I | awk '{print $1}')"
echo "WSL IP: ${WSL_IP}"
