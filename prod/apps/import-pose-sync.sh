#!/usr/bin/env bash
# Import pose index from dev machine export (storageKey join, safe across environments).
set -euo pipefail
IN="${1:-/data/coolify/tmp/pose-sync.jsonl.gz}"
WORK="${POSE_IMPORT_WORK:-/tmp/drinkanddraw-pose-import}"
NET=ob87a74x8ubsbztx6wtdeiep
ENV_FILE=/data/coolify/applications/ob87a74x8ubsbztx6wtdeiep/.env

if [[ ! -f "$IN" ]]; then
  echo "missing export: $IN" >&2
  exit 1
fi

set -a
source "$ENV_FILE"
set +a
export DATABASE_URL="postgresql://drinkanddraw:${POSTGRES_PASSWORD}@db:5432/drinkanddraw"

if [[ ! -d "$WORK/.git" ]]; then
  git clone --depth 1 -b prod/apps https://github.com/Elliades/drinkAndDraw3.git "$WORK"
fi
cd "$WORK"
git fetch --depth 1 origin prod/apps
git reset --hard origin/prod/apps

mkdir -p scripts/.cache
cp "$IN" scripts/.cache/pose-sync.jsonl.gz

docker run --rm \
  --network "$NET" \
  -v "${WORK}:${WORK}" \
  -w "$WORK" \
  -e DATABASE_URL \
  -e NODE_ENV=production \
  node:20-bookworm \
  bash -lc 'apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq openssl ca-certificates > /dev/null && npm ci --quiet && npx tsx scripts/import-pose-by-storage-key.ts --in scripts/.cache/pose-sync.jsonl.gz'

curl -sf -X POST http://127.0.0.1:3081/api/pose/invalidate-cache || true
echo "import done"