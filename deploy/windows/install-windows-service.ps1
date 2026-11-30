Param(
  [string]$TaskName = "SparkFieldServer"
)

$ErrorActionPreference = "Stop"
$ScriptDir = $PSScriptRoot
$RepoRoot = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$LogDir = Join-Path $ScriptDir "logs"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

$RunnerPs1 = Join-Path $ScriptDir "run-daemon.ps1"
@"
`$ErrorActionPreference = 'Continue'
`$EnvFile = '$ScriptDir\.env'
Get-Content `$EnvFile | ForEach-Object {
  if (`$_ -match '^\s*([^#][^=]+)=(.*)$') {
    [Environment]::SetEnvironmentVariable(`$matches[1].Trim(), `$matches[2].Trim(), 'Process')
  }
}
Set-Location '$RepoRoot'
while (`$true) {
  `$ts = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
  Add-Content -Path '$LogDir\server.log' -Value "[`$ts] Starting SparkField server..."
  & pnpm --filter @app/server exec tsx src/index.ts *>> '$LogDir\server.log'
  `$ts2 = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
  Add-Content -Path '$LogDir\server.log' -Value "[`$ts2] Process exited; restarting in 3s..."
  Start-Sleep -Seconds 3
}
"@ | Set-Content -Path $RunnerPs1 -Encoding UTF8

$Action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$RunnerPs1`""
$Trigger = New-ScheduledTaskTrigger -AtStartup
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Days 0)

Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -RunLevel Highest -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName
Write-Host "已注册并启动 Windows 开机自启守护任务：$TaskName（日志：$LogDir\server.log）" -ForegroundColor Green
