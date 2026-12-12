param(
    [string]$ServiceName = "HomePlanner"
)

$ErrorActionPreference = "Stop"

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator
)
if (-not $isAdmin) {
    throw "Administrator privileges are required. Open PowerShell as Administrator and run '.\scripts\uninstall-service.ps1'."
}

$svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if (-not $svc) {
    Write-Host "Windows service '$ServiceName' was not found." -ForegroundColor Yellow
    exit 0
}

if ($svc.Status -ne "Stopped") {
    Write-Host "Stopping Windows service '$ServiceName'..." -ForegroundColor Yellow
    Stop-Service -Name $ServiceName -Force -ErrorAction Stop
    $svc.WaitForStatus("Stopped", [TimeSpan]::FromSeconds(15))
}

& sc.exe delete $ServiceName | Out-Null
Write-Host "Removed Windows service '$ServiceName'." -ForegroundColor Green
