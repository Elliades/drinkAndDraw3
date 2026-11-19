#!/usr/bin/env bash
# Set NEXT_PUBLIC_APP_URL on drinkanddraw Coolify app (build + runtime) and redeploy.
set -euo pipefail

APP_URL="${PUBLIC_APP_URL:-https://drinkndraw.chaos-art.fr}"
APP_UUID="${COOLIFY_APP_UUID:-ob87a74x8ubsbztx6wtdeiep}"

docker exec \
  -e APP_URL="$APP_URL" \
  -e APP_UUID="$APP_UUID" \
  coolify php -r '
require "/var/www/html/vendor/autoload.php";
$app = require_once "/var/www/html/bootstrap/app.php";
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\Application;
use App\Models\EnvironmentVariable;

$application = Application::where("uuid", getenv("APP_UUID"))->firstOrFail();
$appId = $application->id;
$key = "NEXT_PUBLIC_APP_URL";
$val = getenv("APP_URL");

EnvironmentVariable::where("resourceable_type", Application::class)
  ->where("resourceable_id", $appId)
  ->where("key", $key)
  ->delete();

EnvironmentVariable::create([
  "key" => $key,
  "value" => $val,
  "resourceable_type" => Application::class,
  "resourceable_id" => $appId,
  "is_runtime" => true,
  "is_buildtime" => true,
  "is_preview" => false,
  "is_literal" => true,
]);
echo "NEXT_PUBLIC_APP_URL=$val for application id=$appId\n";
'

TOKEN=$(docker exec coolify php -r '
require "/var/www/html/vendor/autoload.php";
$app = require_once "/var/www/html/bootstrap/app.php";
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$user = App\Models\User::first();
$plain = Illuminate\Support\Str::random(64);
$hash = hash("sha256", $plain);
$access = $user->tokens()->create(["name" => "set-public-url", "token" => $hash, "abilities" => ["*"], "team_id" => 0]);
echo $access->id . "|" . $plain;
' | tr -d '\r')

HTTP=$(curl -sS -o /tmp/coolify-public-url.json -w "%{http_code}" -X POST "http://127.0.0.1:8000/api/v1/deploy" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d "{\"uuid\":\"$APP_UUID\",\"force\":true}")
echo "redeploy HTTP $HTTP"
cat /tmp/coolify-public-url.json
echo ""