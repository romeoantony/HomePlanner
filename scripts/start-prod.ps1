param(
    [switch]$SkipBuild,
    [switch]$HttpOnly
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $root "backend\src\HomePlanner.Api"
$proxyDir = Join-Path $root "backend\src\HomePlanner.Proxy"
$webDir = Join-Path $root "web"
$logsDir = Join-Path $root "logs"
$viteBin = Join-Path $webDir "node_modules\vite\bin\vite.js"
$certFile = Join-Path $root "certs\homeplanner.pem"
$keyFile = Join-Path $root "certs\homeplanner-key.pem"

if (-not (Test-Path $viteBin)) {
    throw "Frontend dependencies are missing. Run 'npm install' inside '$webDir' first."
}

$useHttps = (-not $HttpOnly) -and (Test-Path $certFile) -and (Test-Path $keyFile)

New-Item -ItemType Directory -Force -Path $logsDir | Out-Null
$apiLog = Join-Path $logsDir "api.log"
$apiErrLog = Join-Path $logsDir "api.err.log"
$webLog = Join-Path $logsDir "web.log"
$webErrLog = Join-Path $logsDir "web.err.log"
$proxyLog = Join-Path $logsDir "proxy.log"
$proxyErrLog = Join-Path $logsDir "proxy.err.log"

$releaseDll = Join-Path $backendDir "bin\Release\net10.0\HomePlanner.Api.dll"
$proxyDll = Join-Path $proxyDir "bin\Release\net10.0\HomePlanner.Proxy.dll"
$distIndex = Join-Path $webDir "dist\index.html"

$selfCmd = $null
try {
    $selfCmd = (Get-CimInstance Win32_Process -Filter "ProcessId = $PID" -ErrorAction SilentlyContinue).CommandLine
}
catch {
}
$isManagedTask = [bool]($selfCmd -and $selfCmd -match '-NonInteractive')
$stopScript = Join-Path $PSScriptRoot "stop-prod.ps1"
if (Test-Path $stopScript) {
    & $stopScript -KeepScheduledTask:$isManagedTask
}

if (-not $SkipBuild -or -not (Test-Path $releaseDll)) {
    Write-Host "Building .NET backend (Release)..." -ForegroundColor Cyan
    & dotnet build (Join-Path $backendDir "HomePlanner.Api.csproj") -c Release
    if ($LASTEXITCODE -ne 0) { throw "Backend Release build failed." }
}

if ($useHttps -and (-not $SkipBuild -or -not (Test-Path $proxyDll))) {
    Write-Host "Building .NET HTTPS proxy (Release)..." -ForegroundColor Cyan
    & dotnet build (Join-Path $proxyDir "HomePlanner.Proxy.csproj") -c Release
    if ($LASTEXITCODE -ne 0) { throw "Proxy Release build failed." }
}

if (-not $SkipBuild -or -not (Test-Path $distIndex)) {
    Write-Host "Building Vite production bundle..." -ForegroundColor Cyan
    Push-Location $webDir
    try {
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw "Frontend production build failed." }
    }
    finally {
        Pop-Location
    }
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
Write-Host "=== Home Planner Production Servers ===" -ForegroundColor Cyan
if ($useHttps) {
    Write-Host "HTTPS (PC):   https://localhost:8443" -ForegroundColor Green
    if ($lanIp) {
        Write-Host "HTTPS (Wi-Fi): https://${lanIp}:8443" -ForegroundColor Green
    }
}
Write-Host "HTTP (Local): http://localhost:5173 (API :5000)" -ForegroundColor DarkGray
Write-Host "Logs:         $logsDir" -ForegroundColor DarkGray
Write-Host ""

$apiProcess = $null
$webProcess = $null
$proxyProcess = $null

try {
    $apiProcess = Start-Process -FilePath "dotnet" `
        -ArgumentList "`"$releaseDll`" --urls http://0.0.0.0:5000" `
        -WorkingDirectory $backendDir `
        -WindowStyle Hidden `
        -RedirectStandardOutput $apiLog `
        -RedirectStandardError $apiErrLog `
        -PassThru

    $webProcess = Start-Process -FilePath "node" `
        -ArgumentList "`"$viteBin`" preview --host 0.0.0.0 --port 5173" `
        -WorkingDirectory $webDir `
        -WindowStyle Hidden `
        -RedirectStandardOutput $webLog `
        -RedirectStandardError $webErrLog `
        -PassThru

    if ($useHttps) {
        $proxyProcess = Start-Process -FilePath "dotnet" `
            -ArgumentList "`"$proxyDll`"" `
            -WorkingDirectory $proxyDir `
            -WindowStyle Hidden `
            -RedirectStandardOutput $proxyLog `
            -RedirectStandardError $proxyErrLog `
            -PassThru
    }

    while (-not $apiProcess.HasExited -and -not $webProcess.HasExited -and (-not $useHttps -or -not $proxyProcess.HasExited)) {
        Start-Sleep -Seconds 2
    }

    if ($apiProcess.HasExited -and $apiProcess.ExitCode -ne 0) {
        throw "API process exited unexpectedly with code $($apiProcess.ExitCode)."
    }
    if ($webProcess.HasExited -and $webProcess.ExitCode -ne 0) {
        throw "Web process exited unexpectedly with code $($webProcess.ExitCode)."
    }
    if ($useHttps -and $proxyProcess.HasExited -and $proxyProcess.ExitCode -ne 0) {
        throw "HTTPS proxy process exited unexpectedly with code $($proxyProcess.ExitCode)."
    }
}
finally {
    foreach ($proc in @($proxyProcess, $webProcess, $apiProcess)) {
        if ($proc -and -not $proc.HasExited) {
            & taskkill.exe /PID $proc.Id /T /F 2>$null | Out-Null
        }
    }
}
