param(
    [string]$TaskName = "HomePlannerBackground",
    [switch]$StartNow
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$startScript = Join-Path $PSScriptRoot "start-prod.ps1"
$backendProj = Join-Path $root "backend\src\HomePlanner.Api\HomePlanner.Api.csproj"
$proxyProj = Join-Path $root "backend\src\HomePlanner.Proxy\HomePlanner.Proxy.csproj"
$webDir = Join-Path $root "web"

$stopScript = Join-Path $PSScriptRoot "stop-prod.ps1"
if (Test-Path $stopScript) {
    & $stopScript -TaskName $TaskName
}

Write-Host "Building Release backend, HTTPS proxy, and production frontend before registering startup task..." -ForegroundColor Cyan
& dotnet build $backendProj -c Release
if ($LASTEXITCODE -ne 0) { throw "Backend Release build failed." }
& dotnet build $proxyProj -c Release
if ($LASTEXITCODE -ne 0) { throw "HTTPS proxy Release build failed." }

Push-Location $webDir
try {
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend production build failed." }
}
finally {
    Pop-Location
}

$action = New-ScheduledTaskAction `
    -Execute "powershell.exe" `
    -Argument "-WindowStyle Hidden -NonInteractive -ExecutionPolicy Bypass -File `"$startScript`" -SkipBuild" `
    -WorkingDirectory $root

$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -ExecutionTimeLimit ([TimeSpan]::Zero)

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $action `
    -Trigger $trigger `
    -Settings $settings `
    -Description "Starts Home Planner (.NET API + Vite Preview) in the background on home Wi-Fi." `
    -Force | Out-Null

Write-Host "Registered Windows Scheduled Task '$TaskName' (runs hidden at logon)." -ForegroundColor Green

if ($StartNow) {
    Start-ScheduledTask -TaskName $TaskName
    Write-Host "Started '$TaskName' in the background." -ForegroundColor Green
}

Write-Host ""
Write-Host "Tip: If phones on Wi-Fi cannot connect, run PowerShell as Administrator and allow ports 8443 (HTTPS) / 5000 & 5173:" -ForegroundColor Yellow
Write-Host "  New-NetFirewallRule -DisplayName 'Home Planner HTTPS' -Direction Inbound -Protocol TCP -LocalPort 8443 -Profile Private -Action Allow"
Write-Host "  New-NetFirewallRule -DisplayName 'Home Planner API' -Direction Inbound -Protocol TCP -LocalPort 5000 -Profile Private -Action Allow"
Write-Host "  New-NetFirewallRule -DisplayName 'Home Planner Web' -Direction Inbound -Protocol TCP -LocalPort 5173 -Profile Private -Action Allow"
