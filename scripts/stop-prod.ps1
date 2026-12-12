param(
    [string]$TaskName = "HomePlannerBackground",
    [string]$ServiceName = "HomePlanner",
    [switch]$KeepScheduledTask,
    [switch]$KeepService
)

$ErrorActionPreference = "Stop"

$stoppedAny = $false

if (-not $KeepService) {
    $svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
    if ($svc -and $svc.Status -ne "Stopped") {
        $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
            [Security.Principal.WindowsBuiltInRole]::Administrator
        )
        if (-not $isAdmin) {
            throw "Windows service '$ServiceName' is running. Stop it in Services/Task Manager or re-run PowerShell as Administrator."
        }

        Write-Host "Stopping Windows service '$ServiceName'..." -ForegroundColor Yellow
        Stop-Service -Name $ServiceName -Force -ErrorAction Stop
        $svc.WaitForStatus("Stopped", [TimeSpan]::FromSeconds(15))
        $stoppedAny = $true
    }
}

if (-not $KeepScheduledTask) {
    try {
        $task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
        if ($task -and $task.State -eq "Running") {
            Write-Host "Stopping scheduled task '$TaskName'..." -ForegroundColor Yellow
            Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
            $stoppedAny = $true

            for ($i = 0; $i -lt 10; $i++) {
                Start-Sleep -Milliseconds 300
                $task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
                if (-not $task -or $task.State -ne "Running") {
                    break
                }
            }
        }
    }
    catch {
    }
}

$processes = @()
try {
    $processes = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
        Where-Object {
            $_.ProcessId -ne $PID -and
            $_.CommandLine -and (
                $_.CommandLine -match 'HomePlanner\.Api\.(dll|exe)' -or
                $_.CommandLine -match 'HomePlanner\.Proxy\.(dll|exe)' -or
                ($_.CommandLine -match 'vite\.js' -and $_.CommandLine -match '\bpreview\b')
            )
        })
}
catch {
}

foreach ($proc in $processes) {
    Write-Host "Stopping existing process ($($proc.Name), PID $($proc.ProcessId))..." -ForegroundColor Yellow
    & taskkill.exe /PID $proc.ProcessId /T /F 2>$null | Out-Null
    $stoppedAny = $true
}

if ($stoppedAny) {
    Start-Sleep -Milliseconds 800
    Write-Host "Stopped existing Home Planner server(s)." -ForegroundColor Green
}
else {
    Write-Host "No running Home Planner production processes found." -ForegroundColor DarkGray
}
