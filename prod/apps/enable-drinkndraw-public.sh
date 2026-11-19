#!/usr/bin/env bash
# Merge drinkndraw.chaos-art.fr into /mnt/c/apps/proxy/Caddyfile and reload caddy-proxy.
set -euo pipefail

DOMAIN="${DOMAIN:-drinkndraw.chaos-art.fr}"
UPSTREAM="${UPSTREAM:-host.docker.internal:3081}"
PROXY=/mnt/c/apps/proxy
CADDYFILE="$PROXY/Caddyfile"

mkdir -p "$PROXY"
[[ -f "$CADDYFILE" ]] && cp -a "$CADDYFILE" "$CADDYFILE.bak.$(date +%s)"

python3 - "$DOMAIN" "$UPSTREAM" <<'PY'
import sys
from pathlib import Path

domain, upstream = sys.argv[1], sys.argv[2]
path = Path("/mnt/c/apps/proxy/Caddyfile")
text = path.read_text(encoding="utf-8") if path.exists() else ""
lines = text.splitlines(keepends=True)
out = []
i = 0
while i < len(lines):
    line = lines[i]
    stripped = line.strip()
    if stripped.startswith(":80") and "{" in line:
        i += 1
        depth = 1
        while i < len(lines) and depth:
            depth += lines[i].count("{") - lines[i].count("}")
            i += 1
        continue
    if stripped.startswith(domain) or stripped == f"http://{domain} {{":
        i += 1
        depth = 1
        while i < len(lines) and depth:
            depth += lines[i].count("{") - lines[i].count("}")
            i += 1
        continue
    if stripped.startswith(f"http://{domain}") and "{" in line:
        i += 1
        depth = 1
        while i < len(lines) and depth:
            depth += lines[i].count("{") - lines[i].count("}")
            i += 1
        continue
    out.append(line)
    i += 1

block = f"""
http://{domain} {{
	redir https://{domain}{{uri}} permanent
}}

{domain} {{
	encode gzip
	reverse_proxy {upstream} {{
		header_up Host {{host}}
		header_up X-Forwarded-Proto https
		header_up X-Real-IP {{remote_host}}
	}}
}}
"""
path.write_text("".join(out).rstrip() + "\n" + block + "\n", encoding="utf-8")
print(f"merged {domain} -> {upstream}")
PY

if [[ -f /mnt/c/paas/ensure-caddy-proxy-ports.sh ]]; then
  sed -i 's/\r$//' /mnt/c/paas/ensure-caddy-proxy-ports.sh || true
  bash /mnt/c/paas/ensure-caddy-proxy-ports.sh || true
fi

docker exec caddy-proxy caddy validate --config /etc/caddy/Caddyfile
docker exec caddy-proxy caddy reload --config /etc/caddy/Caddyfile
echo "caddy reloaded for ${DOMAIN} -> ${UPSTREAM}"