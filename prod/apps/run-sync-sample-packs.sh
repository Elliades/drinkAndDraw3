#!/usr/bin/env bash
# Ingest + tag only the new sample-pack albums (no full-library USER tag reset).
set -euo pipefail
NET=ob87a74x8ubsbztx6wtdeiep
WORKDIR=/tmp/drinkanddraw-sync
ENV_FILE=/data/coolify/applications/ob87a74x8ubsbztx6wtdeiep/.env
LOG=/mnt/c/paas/tmp/sample-pack-sync.log

ALBUMS=(
  "Horns - Ram Mouflon Bighorn"
  "Daily Sketching Female - Classical Drapery"
  "Daily Sketching Female - Climbing"
  "Daily Sketching Female - Guns High Contrast"
  "Skulls - Museum"
  "Props - Shell"
  "Daily Sketching Female - Tactical"
  "Daily Sketching Female - Asian Manga"
  "Daily Sketching Female - Asian Artistic"
  "Daily Sketching Female - Acting Motion"
  "Daily Sketching Female - Weapons"
  "Daily Sketching Female - Figure"
  "Daily Sketching Female - Single Light"
  "Daily Sketching Female - Dark Academia"
  "Daily Sketching Female - Dark Elegance"
  "Daily Sketching Female - Dark Silk"
  "Daily Sketching Female - Quiet and Wild"
  "Daily Sketching Female - Street"
  "Daily Sketching Female - Best of 2025"
)

set -a
source "$ENV_FILE"
set +a

export DATABASE_URL="postgresql://drinkanddraw:${POSTGRES_PASSWORD}@db:5432/drinkanddraw"
export STORAGE_DRIVER=local
export LOCAL_IMAGE_DIR=/data/images
export MODEL_VIVANT_DIR=/data/images
export THUMB_CACHE_DIR=/data/thumb-cache

if [[ ! -d /mnt/d/Data/ModelVivant ]]; then
  echo "ModelVivant mount missing" >&2
  exit 1
fi

if [[ ! -d "$WORKDIR/.git" ]]; then
  git clone --depth 1 -b prod/apps https://github.com/Elliades/drinkAndDraw3.git "$WORKDIR"
else
  cd "$WORKDIR"
  git fetch --depth 1 origin prod/apps
  git checkout prod/apps
  git reset --hard origin/prod/apps
fi

cp /mnt/c/paas/tmp/scoped-tags-from-tagfiles.ts "$WORKDIR/scripts/scoped-tags-from-tagfiles.ts"

echo "=== sample-pack sync start $(date -Is) ===" | tee "$LOG"

run_node() {
  docker run --rm \
    --network "$NET" \
    -v /mnt/d/Data/ModelVivant:/data/images:ro \
    -v ob87a74x8ubsbztx6wtdeiep_drinkanddraw-thumb-cache:/data/thumb-cache \
    -v "${WORKDIR}:${WORKDIR}" \
    -w "$WORKDIR" \
    -e DATABASE_URL \
    -e STORAGE_DRIVER \
    -e LOCAL_IMAGE_DIR \
    -e MODEL_VIVANT_DIR \
    -e THUMB_CACHE_DIR \
    -e NODE_ENV=production \
    -e NEXT_PUBLIC_APP_URL=http://apps:3081 \
    -e AUTH_SECRET \
    node:20-bookworm \
    bash -lc "$1"
}

echo "npm ci..." | tee -a "$LOG"
run_node 'export NPM_CONFIG_PRODUCTION=false; apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq openssl ca-certificates > /dev/null && npm ci --quiet' 2>&1 | tee -a "$LOG"

for album in "${ALBUMS[@]}"; do
  echo "--- ingest: $album ---" | tee -a "$LOG"
  safe_album=${album//\'/\'\\\'\'}
  run_node "npx tsx scripts/ingest-references.ts --prefix '$safe_album'" 2>&1 | tee -a "$LOG"
done

echo "--- scoped tags ---" | tee -a "$LOG"
PREFIX_CSV=$(IFS=,; echo "${ALBUMS[*]}")
run_node "npx tsx scripts/scoped-tags-from-tagfiles.ts --root /data/images --prefixes '$PREFIX_CSV'" 2>&1 | tee -a "$LOG"

echo "=== sample-pack sync done $(date -Is) ===" | tee -a "$LOG"
