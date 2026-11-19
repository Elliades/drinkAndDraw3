<#
.SYNOPSIS
  Run pose detect + featurize on this PC against prod apps (DB via SSH tunnel).

.DESCRIPTION
  Playwright runs locally (faster CPU). Pose harness + images are loaded from prod
  over Tailscale. Writes go to prod Postgres via SSH tunnel.

  - Stops the apps-server pipeline by default (avoid duplicate work)
  - Starts a Postgres proxy on apps WSL (port 15432)
  - Opens SSH local forward localhost:5433 -> apps:15432

.EXAMPLE
  .\prod\apps\run-pose-pipeline-local.ps1
  .\prod\apps\run-pose-pipeline-local.ps1 -Limit 100
  .\prod\apps\run-pose-pipeline-local.ps1 -UseLocalDev   # serve F:\ModelVivant via local Next (port 3001)
#>
[CmdletBinding()]
param(
    [string]$AppsScript = "c:\workspace\Apps-server\provision\apps.ps1",
    [string]$RemoteHost = $env:APPS_SSH_HOST,
    [string]$ProdBaseUrl = "http://127.0.0.1:3082",
    [int]$AppLocalPort = 3082,
    [string]$ImageRoot = "F:\ModelVivant",
    [int]$DbLocalPort = 5433,
    [int]$DbProxyPort = 15432,
    [int]$DevPort = 3001,
    [switch]$SkipStopRemote,
    [switch]$UseLocalDev,
    [switch]$FeaturizeOnly,
    [int]$Limit = 0,
    [switch]$Force
)

$ErrorActionPreference = "Stop"
if (-not $RemoteHost) { $RemoteHost = "ADMIN@apps" }
$tunnel = $null
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path

function Invoke-AppsBash([string]$Script) {
    & $AppsScript -Bash $Script
    if ($LASTEXITCODE -ne 0) { throw "apps.ps1 failed: $Script" }
}

$logDir = Join-Path $RepoRoot "logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$logFile = Join-Path $logDir ("pose-pipeline-local-{0:yyyyMMdd-HHmmss}.log" -f (Get-Date))
Start-Transcript -Path $logFile | Out-Null

try {
    Write-Host "=== pose pipeline (local PC -> apps prod) ===" -ForegroundColor Cyan
    Write-Host "log: $logFile"

    if (-not $SkipStopRemote) {
        Write-Host "Stopping remote pipeline on apps..." -ForegroundColor Yellow
        Invoke-AppsBash "pkill -9 -f 'scripts/pose-detect' 2>/dev/null || true"
    }

    Write-Host "Starting DB proxy on apps WSL..." -ForegroundColor Yellow
    $proxyScript = Join-Path $PSScriptRoot "start-db-proxy.sh"
    & $AppsScript -Copy $proxyScript -Dest "C:\paas\tmp"
    Invoke-AppsBash "bash /mnt/c/paas/tmp/start-db-proxy.sh"

    $wslIp = (Invoke-AppsBash "hostname -I | awk '{print `$1}'").Trim()
    if (-not $wslIp) { throw "Could not read WSL IP from apps" }
    Write-Host "apps WSL IP: $wslIp"

    $dbUrlLine = (Invoke-AppsBash @'
APP=$(docker ps --filter ancestor=drinkanddraw:prod --format "{{.Names}}" | head -1)
docker inspect "$APP" --format '{{range .Config.Env}}{{println .}}{{end}}' | grep '^DATABASE_URL=' | cut -d= -f2-
'@).Trim()
    if (-not $dbUrlLine) { throw "Could not read DATABASE_URL from apps" }

    $dbUri = [Uri]$dbUrlLine
    $dbUser = $dbUri.UserInfo.Split(":")[0]
    $dbPass = $dbUri.UserInfo.Split(":")[1]
    $dbName = $dbUri.AbsolutePath.TrimStart("/")
    $env:DATABASE_URL = "postgresql://${dbUser}:$dbPass@127.0.0.1:${DbLocalPort}/${dbName}"

    Get-Process ssh -ErrorAction SilentlyContinue | ForEach-Object {
        try {
            $cmd = (Get-CimInstance Win32_Process -Filter "ProcessId=$($_.Id)").CommandLine
            if ($cmd -like "*${DbLocalPort}:*") { Stop-Process -Id $_.Id -Force }
        } catch { }
    }

    Write-Host "Opening SSH tunnels (db:${DbLocalPort}, app:${AppLocalPort})..." -ForegroundColor Yellow
    $tunnel = Start-Process -FilePath "ssh" -ArgumentList @(
        "-N", "-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes",
        "-L", "${DbLocalPort}:${wslIp}:${DbProxyPort}",
        "-L", "${AppLocalPort}:127.0.0.1:3081",
        $RemoteHost
    ) -PassThru -WindowStyle Hidden
    Start-Sleep -Seconds 2
    if ($tunnel.HasExited) { throw "SSH tunnel failed to start" }
    try {
        Invoke-WebRequest -Uri "$ProdBaseUrl/api/health" -UseBasicParsing -TimeoutSec 15 | Out-Null
    } catch {
        throw "Cannot reach prod app via SSH tunnel at $ProdBaseUrl"
    }

    $baseUrl = $ProdBaseUrl
    if ($UseLocalDev) {
        if (-not (Test-Path $ImageRoot)) { throw "Image root not found: $ImageRoot" }
        $env:STORAGE_DRIVER = "local"
        $env:LOCAL_IMAGE_DIR = $ImageRoot
        $env:NODE_ENV = "development"
        $env:NEXT_PUBLIC_APP_URL = "http://localhost:${DevPort}"
        $baseUrl = "http://127.0.0.1:${DevPort}"

        $devLog = Join-Path $logDir "pose-dev-server.log"
        $devErrLog = Join-Path $logDir "pose-dev-server.err.log"
        if (-not (Get-NetTCPConnection -LocalPort $DevPort -ErrorAction SilentlyContinue)) {
            Write-Host "Starting local dev server on :${DevPort} (stop other Next.js first if this fails)..." -ForegroundColor Yellow
            Start-Process -FilePath "npm" -ArgumentList @("run", "dev", "--", "-p", "$DevPort") `
                -WorkingDirectory $RepoRoot -WindowStyle Hidden `
                -RedirectStandardOutput $devLog -RedirectStandardError $devErrLog | Out-Null
            $deadline = (Get-Date).AddMinutes(3)
            do {
                Start-Sleep -Seconds 2
                try {
                    Invoke-WebRequest -Uri "$baseUrl/api/health" -UseBasicParsing -TimeoutSec 5 | Out-Null
                    break
                } catch { }
            } while ((Get-Date) -lt $deadline)
            try {
                Invoke-WebRequest -Uri "$baseUrl/api/health" -UseBasicParsing -TimeoutSec 5 | Out-Null
            } catch {
                throw "Local dev server failed; stop other Next.js instances and retry, or omit -UseLocalDev"
            }
        }
    }

    Push-Location $RepoRoot
    try {
        if (-not (Test-Path "node_modules")) {
            Write-Host "npm ci..." -ForegroundColor Yellow
            npm ci --include=dev
        }
        if (-not $FeaturizeOnly) {
            Write-Host "Playwright chromium..." -ForegroundColor Yellow
            npx playwright install chromium | Out-Null

            Write-Host "base-url: $baseUrl" -ForegroundColor DarkGray
            Write-Host "--- pose:detect ---" -ForegroundColor Green
            & npm run pose:detect -- --base-url $baseUrl $(if ($Limit -gt 0) { @("--limit", "$Limit") }) $(if ($Force) { "--force" })
            if ($LASTEXITCODE -ne 0) { throw "pose:detect failed" }
        }

        Write-Host "--- pose:featurize ---" -ForegroundColor Green
        & npm run pose:featurize -- $(if ($Limit -gt 0) { @("--limit", "$Limit") }) $(if ($Force) { "--force" })
        if ($LASTEXITCODE -ne 0) { throw "pose:featurize failed" }

        try {
            Invoke-WebRequest -Uri "http://127.0.0.1:3081/api/pose/invalidate-cache" -Method POST -UseBasicParsing | Out-Null
        } catch {
            try {
                Invoke-WebRequest -Uri "$ProdBaseUrl/api/pose/invalidate-cache" -Method POST -UseBasicParsing | Out-Null
            } catch { }
        }

        Write-Host "=== done ===" -ForegroundColor Green
    } finally {
        Pop-Location
    }
} finally {
    if ($tunnel -and -not $tunnel.HasExited) {
        Stop-Process -Id $tunnel.Id -Force -ErrorAction SilentlyContinue
    }
    Stop-Transcript | Out-Null
}
