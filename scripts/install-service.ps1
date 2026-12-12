param(
    [string]$ServiceName = "HomePlanner",
    [string]$DisplayName = "Home Planner",
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator
)
if (-not $isAdmin) {
    throw "Administrator privileges are required. Open PowerShell as Administrator and run '.\scripts\install-service.ps1'."
}

$root = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $root "backend\src\HomePlanner.Api"
$backendProj = Join-Path $backendDir "HomePlanner.Api.csproj"
$webDir = Join-Path $root "web"
$releaseExe = Join-Path $backendDir "bin\Release\net10.0\HomePlanner.Api.exe"

# Remove legacy logon Scheduled Task if present so it does not compete for ports with the service.
$uninstallStartup = Join-Path $PSScriptRoot "uninstall-startup.ps1"
if (Test-Path $uninstallStartup) {
    & $uninstallStartup | Out-Null
}

$stopScript = Join-Path $PSScriptRoot "stop-prod.ps1"
if (Test-Path $stopScript) {
    & $stopScript -ServiceName $ServiceName
}

if (-not $SkipBuild -or -not (Test-Path $releaseExe)) {
    Write-Host "Building .NET backend (Release)..." -ForegroundColor Cyan
    & dotnet build $backendProj -c Release
    if ($LASTEXITCODE -ne 0) { throw "Backend Release build failed." }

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

if (-not (Test-Path $releaseExe)) {
    throw "Expected executable not found at '$releaseExe'."
}

$existing = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if ($existing) {
    if ($existing.Status -ne "Stopped") {
        Stop-Service -Name $ServiceName -Force -ErrorAction Stop
        $existing.WaitForStatus("Stopped", [TimeSpan]::FromSeconds(15))
    }

    Write-Host "Replacing existing '$ServiceName' service registration..." -ForegroundColor Yellow
    & sc.exe delete $ServiceName | Out-Null
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Milliseconds 250
        if (-not (Get-Service -Name $ServiceName -ErrorAction SilentlyContinue)) {
            break
        }
    }
}

$binaryPath = "`"$releaseExe`" --standalone --contentRoot `"$backendDir`""
New-Service `
    -Name $ServiceName `
    -BinaryPathName $binaryPath `
    -DisplayName $DisplayName `
    -Description "Home Planner server hosting the API, Web UI, and HTTPS endpoint on your home Wi-Fi." `
    -StartupType Automatic | Out-Null

& sc.exe failure $ServiceName reset= 86400 actions= restart/5000/restart/5000/restart/5000 | Out-Null

# Ensure LAN firewall rules exist for Home Planner ports on Private networks.
$firewallPorts = @(
    @{ Name = "Home Planner HTTPS"; Port = 8443 },
    @{ Name = "Home Planner API"; Port = 5000 },
    @{ Name = "Home Planner Web"; Port = 5173 }
)
foreach ($rule in $firewallPorts) {
    if (-not (Get-NetFirewallRule -DisplayName $rule.Name -ErrorAction SilentlyContinue)) {
        New-NetFirewallRule `
            -DisplayName $rule.Name `
            -Direction Inbound `
            -Protocol TCP `
            -LocalPort $rule.Port `
            -Profile Private `
            -Action Allow | Out-Null
    }
}

Write-Host "Starting Windows service '$ServiceName'..." -ForegroundColor Cyan
Start-Service -Name $ServiceName
$svc = Get-Service -Name $ServiceName
$svc.WaitForStatus("Running", [TimeSpan]::FromSeconds(20))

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

$hasHttps = (Test-Path (Join-Path $root "certs\homeplanner.pem")) -and (Test-Path (Join-Path $root "certs\homeplanner-key.pem"))

Write-Host ""
Write-Host "=== Home Planner Windows Service Installed & Running ===" -ForegroundColor Green
Write-Host "Service Name: $ServiceName ($DisplayName)" -ForegroundColor Cyan
Write-Host "Check status: Task Manager -> Services -> $ServiceName  (or services.msc)" -ForegroundColor DarkGray
if ($hasHttps) {
    Write-Host "HTTPS (PC):   https://localhost:8443" -ForegroundColor Green
    if ($lanIp) {
        Write-Host "HTTPS (Wi-Fi): https://${lanIp}:8443" -ForegroundColor Green
    }
}
Write-Host "HTTP (Local): http://localhost:5173 (API :5000)" -ForegroundColor DarkGray
