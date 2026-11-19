<#
.SYNOPSIS
  Public HTTPS for drinkAndDraw at https://drinkndraw.chaos-art.fr (proxy -> :3081).

.EXAMPLE
  ./prod/apps/enable-drinkndraw-public.ps1
  $env:HOSTINGER_API_TOKEN = '...'; ./prod/apps/enable-drinkndraw-public.ps1 -SetCoolifyUrl
#>
param(
    [string]$RemoteHost = $(if ($env:APPS_SSH_HOST) { $env:APPS_SSH_HOST } else { 'ADMIN@apps' }),
    [string]$Distro     = 'Ubuntu-24.04',
    [string]$Domain     = 'drinkndraw.chaos-art.fr',
    [string]$Upstream   = 'host.docker.internal:3081',
    [switch]$SetCoolifyUrl
)

$ErrorActionPreference = 'Stop'
$sshOpts = @('-o', 'BatchMode=yes', '-o', 'ConnectTimeout=30')
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$src = Join-Path $PSScriptRoot 'enable-drinkndraw-public.sh'
$leaf = 'enable-drinkndraw-public.sh'
$tmp = Join-Path $env:TEMP $leaf

$text = [IO.File]::ReadAllText($src) -replace "`r`n", "`n" -replace "`r", "`n"
[IO.File]::WriteAllText($tmp, $text, (New-Object Text.UTF8Encoding $false))

ssh @sshOpts $RemoteHost "if not exist C:\paas\tmp mkdir C:\paas\tmp" | Out-Null
scp @sshOpts $tmp "${RemoteHost}:C:\paas\tmp\$leaf" | Out-Null
Remove-Item $tmp -ErrorAction SilentlyContinue

Write-Host "=== Caddy site $Domain -> $Upstream ===" -ForegroundColor Green
$bashCmd = "DOMAIN=$Domain UPSTREAM=$Upstream bash /mnt/c/paas/tmp/$leaf"
ssh @sshOpts $RemoteHost "wsl -d $Distro -u root -- $bashCmd"

$appsRoot = if ($env:APPS_SERVER_ROOT) { $env:APPS_SERVER_ROOT } else { 'c:\workspace\Apps-server' }
$dnsScript = Join-Path $appsRoot 'provision\set-art-publisher-dns.ps1'
$sub = ($Domain -split '\.')[0]
if ($env:HOSTINGER_API_TOKEN -and (Test-Path $dnsScript)) {
    Write-Host "=== DNS A ($sub.chaos-art.fr) ===" -ForegroundColor Green
    & $dnsScript -Subdomain $sub
    Start-Sleep -Seconds 15
    ssh @sshOpts $RemoteHost "wsl -d $Distro -u root -- docker exec caddy-proxy caddy reload --config /etc/caddy/Caddyfile"
} else {
    Write-Host "DNS: Hostinger A record Name=$sub -> 82.67.44.57 (or run set-art-publisher-dns.ps1)" -ForegroundColor Yellow
}

if ($SetCoolifyUrl) {
    Write-Host "=== Coolify NEXT_PUBLIC_APP_URL + redeploy ===" -ForegroundColor Green
    $setUrlSh = Join-Path $PSScriptRoot 'set-public-url.sh'
    if (-not (Test-Path $setUrlSh)) { throw "Missing $setUrlSh" }
    $t2 = [IO.File]::ReadAllText($setUrlSh) -replace "`r`n", "`n" -replace "`r", "`n"
    [IO.File]::WriteAllText($tmp, $t2, (New-Object Text.UTF8Encoding $false))
    scp @sshOpts $tmp "${RemoteHost}:C:\paas\tmp\set-public-url.sh" | Out-Null
    ssh @sshOpts $RemoteHost "wsl -d $Distro -u root -- PUBLIC_APP_URL=https://$Domain bash /mnt/c/paas/tmp/set-public-url.sh"
}

Write-Host ""
Write-Host "Done." -ForegroundColor Green
Write-Host "  Public:    https://$Domain/"
Write-Host "  Tailscale: http://draw.apps.chaos-art.fr/"
Write-Host "  LAN:       http://apps:3081/"
Write-Host "  Set build URL: ./prod/apps/enable-drinkndraw-public.ps1 -SetCoolifyUrl" -ForegroundColor DarkGray