param(
    [switch]$Https
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $root "backend\src\HomePlanner.Api"
$proxyDir = Join-Path $root "backend\src\HomePlanner.Proxy"
$webDir = Join-Path $root "web"
$certFile = Join-Path $root "certs\homeplanner.pem"
$keyFile = Join-Path $root "certs\homeplanner-key.pem"

$viteBin = Join-Path $webDir "node_modules\vite\bin\vite.js"
if (-not (Test-Path $viteBin)) {
    throw "Frontend dependencies are missing. Run 'npm install' inside '$webDir' first."
}

if ($Https -and (-not (Test-Path $certFile) -or -not (Test-Path $keyFile))) {
    throw "HTTPS certificates were not found. Run '.\scripts\setup-https-certs.ps1' first."
}

$upIfaces = @(Get-NetAdapter -ErrorAction SilentlyContinue |
    Where-Object {
        $_.Status -eq "Up" -and
        $_.InterfaceDescription -notmatch "VirtualBox|VMware|Hyper-V|Loopback"
    } |
    Select-Object -ExpandProperty ifIndex)

$lanIp = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object {
        $_.AddressState -eq "Preferred" -and
        $_.IPAddress -notlike "127.*" -and
        $_.IPAddress -notlike "169.254.*" -and
        $_.PrefixOrigin -ne "WellKnown" -and
        ($upIfaces.Count -eq 0 -or $upIfaces -contains $_.InterfaceIndex)
    } |
    Sort-Object InterfaceMetric |
    Select-Object -First 1 -ExpandProperty IPAddress)

Write-Host ""
Write-Host "=== Home Planner Dev Servers ===" -ForegroundColor Cyan
if ($Https) {
    Write-Host "HTTPS (PC):   https://localhost:8443" -ForegroundColor Green
    if ($lanIp) {
        Write-Host "HTTPS (Wi-Fi): https://${lanIp}:8443" -ForegroundColor Green
    }
    Write-Host "HTTP (Local): http://localhost:5173 (API :5000)" -ForegroundColor DarkGray
}
else {
    Write-Host "Local PC:   http://localhost:5173" -ForegroundColor Green
    if ($lanIp) {
        Write-Host "Home Wi-Fi: http://${lanIp}:5173" -ForegroundColor Green
        Write-Host "API (LAN):  http://${lanIp}:5000" -ForegroundColor DarkGray
    }
}
Write-Host "Press Ctrl+C to stop servers." -ForegroundColor Yellow
Write-Host ""

$apiProcess = $null
$webProcess = $null
$proxyProcess = $null

try {
    $apiProcess = Start-Process -FilePath "dotnet" `
        -ArgumentList "run --urls http://0.0.0.0:5000" `
        -WorkingDirectory $backendDir `
        -NoNewWindow -PassThru

    $webProcess = Start-Process -FilePath "node" `
        -ArgumentList "`"$viteBin`" --host 0.0.0.0 --port 5173" `
        -WorkingDirectory $webDir `
        -NoNewWindow -PassThru

    $watchIds = @($apiProcess.Id, $webProcess.Id)
    if ($Https) {
        $proxyProcess = Start-Process -FilePath "dotnet" `
            -ArgumentList "run" `
            -WorkingDirectory $proxyDir `
            -NoNewWindow -PassThru
        $watchIds += $proxyProcess.Id
    }

    Wait-Process -Id $watchIds
}
finally {
    foreach ($proc in @($proxyProcess, $webProcess, $apiProcess)) {
        if ($proc -and -not $proc.HasExited) {
            & taskkill.exe /PID $proc.Id /T /F 2>$null | Out-Null
        }
    }
}
