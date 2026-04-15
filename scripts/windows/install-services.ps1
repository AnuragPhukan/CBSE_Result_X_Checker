$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectDir = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$TaskName = "CBSE-Result-Checker"
$RunScript = (Join-Path $ProjectDir "scripts\run-checker.cmd")

New-Item -ItemType Directory -Force -Path (Join-Path $ProjectDir "artifacts\logs") | Out-Null

$Command = 'cmd.exe /c "' + $RunScript + '"'

schtasks /Create /TN $TaskName /SC ONLOGON /TR $Command /F | Out-Null
Write-Output "Task Scheduler entry installed."
