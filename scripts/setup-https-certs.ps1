param(
    [string[]]$ExtraHosts = @()
)

$ErrorActionPreference = "Stop"

$mkcertCmd = Get-Command mkcert -ErrorAction SilentlyContinue
$winGetLink = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links\mkcert.exe"
$winGetPackage = Get-ChildItem -Path (Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Packages") -Filter "mkcert*.exe" -Recurse -ErrorAction SilentlyContinue |
    Select-Object -First 1 -ExpandProperty FullName

$mkcertBin = if ($mkcertCmd) {
    $mkcertCmd.Source
}
elseif (Test-Path $winGetLink) {
    $winGetLink
}
elseif ($winGetPackage -and (Test-Path $winGetPackage)) {
    $winGetPackage
}
else {
    $null
}

if (-not $mkcertBin) {
    Write-Host "mkcert is not installed." -ForegroundColor Red
    Write-Host "Install it first with:  winget install FiloSottile.mkcert" -ForegroundColor Yellow
    Write-Host "Then re-run:            .\scripts\setup-https-certs.ps1" -ForegroundColor Yellow
    exit 1
}

$root = Split-Path -Parent $PSScriptRoot
$certsDir = Join-Path $root "certs"
New-Item -ItemType Directory -Force -Path $certsDir | Out-Null

Write-Host "Installing mkcert local Root CA into Windows Trust Store..." -ForegroundColor Cyan
& $mkcertBin -install
if ($LASTEXITCODE -ne 0) { throw "mkcert -install failed." }

$upIfaces = @(Get-NetAdapter -ErrorAction SilentlyContinue |
    Where-Object {
        $_.Status -eq "Up" -and
        $_.InterfaceDescription -notmatch "VirtualBox|VMware|Hyper-V|Loopback"
    } |
    Select-Object -ExpandProperty ifIndex)

$lanIps = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object {
        $_.AddressState -eq "Preferred" -and
        $_.IPAddress -notlike "127.*" -and
        $_.IPAddress -notlike "169.254.*" -and
        $_.PrefixOrigin -ne "WellKnown" -and
        ($upIfaces.Count -eq 0 -or $upIfaces -contains $_.InterfaceIndex)
    } |
    Select-Object -ExpandProperty IPAddress)

$pcHost = $env:COMPUTERNAME.ToLowerInvariant()
$sanList = [System.Collections.Generic.List[string]]::new()
foreach ($entry in @("localhost", "127.0.0.1", "::1", $pcHost, "$pcHost.local") + $lanIps + $ExtraHosts) {
    if (-not [string]::IsNullOrWhiteSpace($entry) -and -not $sanList.Contains($entry.Trim())) {
        $sanList.Add($entry.Trim())
    }
}

$certFile = Join-Path $certsDir "homeplanner.pem"
$keyFile = Join-Path $certsDir "homeplanner-key.pem"

Write-Host "Generating TLS certificate for: $($sanList -join ', ')" -ForegroundColor Cyan
& $mkcertBin -cert-file $certFile -key-file $keyFile @sanList
if ($LASTEXITCODE -ne 0) { throw "Failed to generate mkcert certificate." }

$caRoot = (& $mkcertBin -CAROOT).Trim()
$caSource = Join-Path $caRoot "rootCA.pem"
$caTarget = Join-Path $certsDir "rootCA.crt"
if (Test-Path $caSource) {
    Copy-Item -Path $caSource -Destination $caTarget -Force
}

Write-Host ""
Write-Host "HTTPS certificates created in: $certsDir" -ForegroundColor Green
Write-Host "  Cert:    $certFile"
Write-Host "  Key:     $keyFile"
if (Test-Path $caTarget) {
    Write-Host "  Root CA: $caTarget"
}
Write-Host ""
Write-Host "To trust HTTPS on your phone (for full PWA Add-to-Home-Screen):" -ForegroundColor Yellow
Write-Host "  1. Copy 'certs\rootCA.crt' to your phone (AirDrop, USB, email, or local share)."
Write-Host "  2. iOS: Open rootCA.crt -> Settings > Profile Downloaded > Install, then Settings > General > About > Certificate Trust Settings > enable Full Trust."
Write-Host "  3. Android: Settings > Security > Encryption & credentials > Install a certificate > CA certificate."
