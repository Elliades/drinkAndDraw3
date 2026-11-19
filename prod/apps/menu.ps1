<#
.SYNOPSIS
  Menu git + deploiement Coolify pour drinkAndDraw (apps).

.EXAMPLE
  npm run ops
  ./prod/apps/menu.ps1
  ./prod/apps/menu.ps1 -Action status
  ./prod/apps/menu.ps1 -Action commit -Message "Fix library scroll"
  ./prod/apps/menu.ps1 -Action ship -Message "Ship library scroll"
#>
[CmdletBinding()]
param(
    [ValidateSet('menu', 'status', 'diff', 'log', 'commit', 'push', 'pull', 'deploy', 'health', 'ship')]
    [string]$Action = 'menu',
    [string]$Message,
    [string]$AppsServerRoot = $(if ($env:APPS_SERVER_ROOT) { $env:APPS_SERVER_ROOT } else { 'c:\workspace\Apps-server' })
)

$ErrorActionPreference = 'Stop'
$Repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$AppsPs1 = Join-Path $AppsServerRoot 'provision\apps.ps1'
$RedeploySh = Join-Path $PSScriptRoot 'redeploy-coolify.sh'
$SecretPatterns = @(
    '(^|/)\.env$',
    '(^|/)\.env\.',
    'credentials',
    '\.pem$',
    'id_rsa'
)

function Write-Title([string]$Text) {
    Write-Host ""
    Write-Host "=== $Text ===" -ForegroundColor Cyan
}

function Invoke-Git {
    param([Parameter(ValueFromRemainingArguments = $true)][string[]]$GitArgs)
    & git -C $Repo @GitArgs
    if ($LASTEXITCODE -ne 0) { throw "git $($GitArgs -join ' ') a echoue ($LASTEXITCODE)" }
}

function Get-Branch {
    return (& git -C $Repo rev-parse --abbrev-ref HEAD).Trim()
}

function Test-AppsHelper {
    if (-not (Test-Path $AppsPs1)) {
        throw "Script apps introuvable: $AppsPs1"
    }
}

function Invoke-AppsBash([string]$Bash) {
    Test-AppsHelper
    & $AppsPs1 -Bash $Bash
    if ($LASTEXITCODE -ne 0) { throw "Commande apps a echoue ($LASTEXITCODE)" }
}

function Get-RunningDeploy {
    $bash = @'
name=$(docker ps --filter ancestor=drinkanddraw:prod --format "{{.Names}}" | head -1 || true)
if [ -z "$name" ]; then
  echo "name=-"
  echo "status=down"
  echo "commit=-"
  echo "health=000"
  exit 0
fi
st=$(docker ps --filter name="$name" --format "{{.Status}}" | head -1 || true)
commit=$(docker inspect "$name" --format "{{range .Config.Env}}{{println .}}{{end}}" | sed -n "s/^SOURCE_COMMIT=//p" | head -1 || true)
hc=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3081/api/health || true)
echo "name=$name"
echo "status=$st"
echo "commit=${commit:-"-"}"
echo "health=${hc:-000}"
'@
    $raw = & $AppsPs1 -Bash $bash
    $map = @{}
    foreach ($line in @($raw)) {
        if ($line -match '^(\w+)=(.*)$') { $map[$Matches[1]] = $Matches[2].Trim() }
    }
    return $map
}

function Show-Status {
    Write-Title "Etat git"
    $branch = Get-Branch
    $local = (& git -C $Repo rev-parse --short HEAD).Trim()
    $origin = (& git -C $Repo rev-parse --short "origin/$branch" 2>$null)
    if (-not $origin) { $origin = "(pas de origin/$branch)" }
    Write-Host "Branche : $branch"
    Write-Host "Local   : $local"
    Write-Host "Origin  : $origin"
    & git -C $Repo status -sb
    Write-Host ""
    & git -C $Repo log -5 --oneline

    Write-Title "Prod apps"
    try {
        $live = Get-RunningDeploy
        $short = if ($live.commit -and $live.commit.Length -ge 7) { $live.commit.Substring(0, 7) } else { $live.commit }
        Write-Host "Conteneur : $($live.name)"
        Write-Host "Etat      : $($live.status)"
        Write-Host "Commit    : $short"
        Write-Host "Health    : $($live.health)"
        Write-Host "LAN       : http://apps:3081"
        Write-Host "Tailscale : http://100.93.92.42:3081"
        if ($short -and $local.StartsWith($short.Substring(0, [Math]::Min(7, $short.Length)))) {
            Write-Host "Prod alignee sur HEAD local." -ForegroundColor Green
        } else {
            Write-Host "Prod differente de HEAD local." -ForegroundColor Yellow
        }
    } catch {
        Write-Host "Impossible de joindre apps: $($_.Exception.Message)" -ForegroundColor Yellow
    }
}

function Show-Diff {
    Write-Title "Diff"
    & git -C $Repo diff --stat
    Write-Host ""
    & git -C $Repo diff
}

function Show-Log {
    Write-Title "Historique"
    & git -C $Repo log -20 --oneline --decorate
}

function Test-SecretPath([string]$Path) {
    $norm = $Path -replace '\\', '/'
    foreach ($pattern in $SecretPatterns) {
        if ($norm -match $pattern -and $norm -notmatch '\.env\.example$') { return $true }
    }
    return $false
}

function Get-DirtyPaths {
    $lines = & git -C $Repo status --porcelain
    $paths = @()
    foreach ($line in @($lines)) {
        if (-not $line) { continue }
        $path = $line.Substring(3).Trim()
        if ($path -match ' -> ') { $path = ($path -split ' -> ')[-1] }
        $paths += $path
    }
    return $paths
}

function Invoke-Commit {
    param([string]$CommitMessage)
    $paths = @(Get-DirtyPaths)
    if ($paths.Count -eq 0) {
        Write-Host "Rien a committer." -ForegroundColor Yellow
        return $false
    }
    $secrets = @($paths | Where-Object { Test-SecretPath $_ })
    if ($secrets.Count -gt 0) {
        Write-Host "Fichiers secrets refuses:" -ForegroundColor Red
        $secrets | ForEach-Object { Write-Host "  $_" }
        throw "Commit annule: retire les secrets de la zone de travail."
    }

    Write-Title "Fichiers"
    & git -C $Repo status -sb
    if (-not $CommitMessage) {
        $CommitMessage = Read-Host "Message de commit"
    }
    if (-not $CommitMessage.Trim()) { throw "Message de commit vide." }

    if ($Action -eq 'menu' -or $Action -eq 'ship') {
        $ok = Read-Host "Committer ces fichiers ? [o/N]"
        if ($ok -notmatch '^[oOyY]') {
            Write-Host "Commit annule."
            return $false
        }
    }

    # .cache / .claude sont locaux a la machine, pas au site.
    Invoke-Git add -A -- . ':(exclude).cache' ':(exclude).claude'
    $stagedSecrets = @(& git -C $Repo diff --cached --name-only | Where-Object { Test-SecretPath $_ })
    if ($stagedSecrets.Count -gt 0) {
        Invoke-Git reset HEAD -- @stagedSecrets
        throw "Secrets retires de l'index: $($stagedSecrets -join ', ')"
    }
    Invoke-Git commit -m $CommitMessage.Trim()
    Write-Host "Commit cree." -ForegroundColor Green
    return $true
}

function Invoke-Push {
    $branch = Get-Branch
    Write-Title "Push $branch"
    if ($branch -ne 'prod/apps') {
        $ok = Read-Host "Branche '$branch' (pas prod/apps). Continuer ? [o/N]"
        if ($ok -notmatch '^[oOyY]') { return }
    }
    Invoke-Git push -u origin HEAD
    Write-Host "Push termine." -ForegroundColor Green
}

function Invoke-Pull {
    Write-Title "Pull"
    Invoke-Git pull --ff-only
}

function Invoke-Redeploy {
    Write-Title "Deploiement Coolify"
    if (-not (Test-Path $RedeploySh)) { throw "Script manquant: $RedeploySh" }
    $body = [System.IO.File]::ReadAllText($RedeploySh) -replace "`r`n", "`n" -replace "`r", "`n"
    $b64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($body))
    Invoke-AppsBash "echo $b64 | base64 -d | bash"
}

function Wait-Deploy([string]$TargetFull) {
    $want = $TargetFull.Substring(0, 7)
    Write-Host "Attente du commit $want (max ~15 min)..."
    for ($i = 1; $i -le 40; $i++) {
        Start-Sleep -Seconds 20
        try {
            $live = Get-RunningDeploy
        } catch {
            Write-Host "[$i] apps injoignable"
            continue
        }
        $short = if ($live.commit -and $live.commit.Length -ge 7) { $live.commit.Substring(0, 7) } else { '-' }
        Write-Host "[$i] $($live.status) commit=$short health=$($live.health)"
        if ($short.StartsWith($want) -and $live.health -eq '200' -and $live.status -match 'healthy') {
            Write-Host "Deploiement pret: $short" -ForegroundColor Green
            return
        }
    }
    throw "Timeout: le conteneur n'a pas pris le commit $want."
}

function Invoke-Deploy {
    $branch = Get-Branch
    $local = (& git -C $Repo rev-parse HEAD).Trim()
    $origin = (& git -C $Repo rev-parse "origin/$branch" 2>$null)
    if ($origin) { $origin = $origin.Trim() }
    if ($branch -ne 'prod/apps') {
        throw "Deploiement prevu pour prod/apps (branche actuelle: $branch)."
    }
    if (-not $origin -or $origin -ne $local) {
        Write-Host "HEAD local n'est pas sur origin/$branch. Push d'abord." -ForegroundColor Yellow
        return
    }
    $dirty = @(Get-DirtyPaths)
    if ($dirty.Count -gt 0) {
        Write-Host "Travail local non commite: le deploiement n'inclut que origin/prod/apps." -ForegroundColor Yellow
    }
    Invoke-Redeploy
    Wait-Deploy $local
    Show-Status
}

function Invoke-Health {
    Write-Title "Sante"
    $live = Get-RunningDeploy
    Write-Host ($live | Out-String)
    if ($live.health -ne '200') { throw "Health HTTP $($live.health)" }
}

function Invoke-Ship {
    param([string]$CommitMessage)
    $dirty = @(Get-DirtyPaths)
    if ($dirty.Count -gt 0) {
        $committed = Invoke-Commit -CommitMessage $CommitMessage
        if (-not $committed) { return }
    } else {
        Write-Host "Arbre de travail propre."
    }
    Invoke-Push
    Invoke-Deploy
}

function Show-Menu {
    Write-Host ""
    Write-Host "drinkAndDraw — git / apps" -ForegroundColor Cyan
    Write-Host "  1  Etat (git + prod)"
    Write-Host "  2  Diff"
    Write-Host "  3  Historique"
    Write-Host "  4  Commit"
    Write-Host "  5  Push"
    Write-Host "  6  Pull"
    Write-Host "  7  Deployer sur apps"
    Write-Host "  8  Sante"
    Write-Host "  9  Ship (commit + push + deploy)"
    Write-Host "  0  Quitter"
}

if ($Action -ne 'menu') {
    switch ($Action) {
        'status' { Show-Status }
        'diff' { Show-Diff }
        'log' { Show-Log }
        'commit' { Invoke-Commit -CommitMessage $Message | Out-Null }
        'push' { Invoke-Push }
        'pull' { Invoke-Pull }
        'deploy' { Invoke-Deploy }
        'health' { Invoke-Health }
        'ship' { Invoke-Ship -CommitMessage $Message }
    }
    exit 0
}

while ($true) {
    Show-Menu
    $choice = Read-Host "Choix"
    try {
        switch ($choice) {
            '1' { Show-Status }
            '2' { Show-Diff }
            '3' { Show-Log }
            '4' { Invoke-Commit | Out-Null }
            '5' { Invoke-Push }
            '6' { Invoke-Pull }
            '7' { Invoke-Deploy }
            '8' { Invoke-Health }
            '9' { Invoke-Ship }
            '0' { exit 0 }
            default { Write-Host "Choix inconnu." -ForegroundColor Yellow }
        }
    } catch {
        Write-Host $_.Exception.Message -ForegroundColor Red
    }
}
