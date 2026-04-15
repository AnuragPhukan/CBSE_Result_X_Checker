$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
& (Join-Path $ScriptDir "install-services.ps1")

$TaskName = "CBSE-Result-Checker"
schtasks /End /TN $TaskName 2>$null | Out-Null
schtasks /Run /TN $TaskName | Out-Null
Write-Output "CBSE checker started."
