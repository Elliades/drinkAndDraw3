#!/usr/bin/env bash
# Trigger Coolify redeploy for drinkanddraw (prod/apps).
set -euo pipefail
APP_UUID="${COOLIFY_APP_UUID:-ob87a74x8ubsbztx6wtdeiep}"

TOKEN=$(docker exec coolify php -r '
require "/var/www/html/vendor/autoload.php";
$app = require_once "/var/www/html/bootstrap/app.php";
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$user = App\Models\User::first();
$plain = Illuminate\Support\Str::random(64);
$hash = hash("sha256", $plain);
$access = $user->tokens()->create(["name" => "redeploy-drinkanddraw", "token" => $hash, "abilities" => ["*"], "team_id" => 0]);
echo $access->id . "|" . $plain;
' | tr -d '\r')

HTTP=$(curl -sS -o /tmp/coolify-dnd-deploy.json -w "%{http_code}" -X POST "http://127.0.0.1:8000/api/v1/deploy" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d "{\"uuid\":\"$APP_UUID\",\"force\":true}")
echo "redeploy HTTP $HTTP"
cat /tmp/coolify-dnd-deploy.json
echo ""
