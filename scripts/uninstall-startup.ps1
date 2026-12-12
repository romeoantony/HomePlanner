param(
    [string]$TaskName = "HomePlannerBackground"
)

$ErrorActionPreference = "Stop"

$task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if (-not $task) {
    Write-Host "Scheduled task '$TaskName' was not found." -ForegroundColor Yellow
}
else {
    if ($task.State -eq "Running") {
        Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    }

    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    Write-Host "Removed scheduled task '$TaskName'." -ForegroundColor Green
}

$stopScript = Join-Path $PSScriptRoot "stop-prod.ps1"
if (Test-Path $stopScript) {
    & $stopScript -TaskName $TaskName -KeepScheduledTask
}
