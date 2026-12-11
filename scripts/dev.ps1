$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $root "backend\src\HomePlanner.Api"
$webDir = Join-Path $root "web"

# Find the primary private LAN IPv4 address for home Wi-Fi access
$lanIp = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object {
        $_.IPAddress -notlike "127.*" -and
        $_.IPAddress -notlike "169.254.*" -and
        $_.PrefixOrigin -ne "WellKnown"
    } |
    Sort-Object InterfaceMetric |
    Select-Object -First 1 -ExpandProperty IPAddress)

Write-Host ""
Write-Host "=== Home Planner Dev Servers ===" -ForegroundColor Cyan
Write-Host "Local PC:   http://localhost:5173" -ForegroundColor Green
if ($lanIp) {
    Write-Host "Home Wi-Fi: http://${lanIp}:5173" -ForegroundColor Green
    Write-Host "API (LAN):  http://${lanIp}:5000" -ForegroundColor DarkGray
}
Write-Host "Press Ctrl+C to stop both servers." -ForegroundColor Yellow
Write-Host ""

$viteBin = Join-Path $webDir "node_modules\vite\bin\vite.js"
if (-not (Test-Path $viteBin)) {
    throw "Frontend dependencies are missing. Run 'npm install' inside '$webDir' first."
}

$apiProcess = $null
$webProcess = $null

try {
    $apiProcess = Start-Process -FilePath "dotnet" `
        -ArgumentList "run --urls http://0.0.0.0:5000" `
        -WorkingDirectory $backendDir `
        -NoNewWindow -PassThru

    $webProcess = Start-Process -FilePath "node" `
        -ArgumentList "`"$viteBin`" --host 0.0.0.0 --port 5173" `
        -WorkingDirectory $webDir `
        -NoNewWindow -PassThru

    Wait-Process -Id $apiProcess.Id, $webProcess.Id
}
finally {
    foreach ($proc in @($webProcess, $apiProcess)) {
        if ($proc -and -not $proc.HasExited) {
            & taskkill.exe /PID $proc.Id /T /F 2>$null | Out-Null
        }
    }
}
