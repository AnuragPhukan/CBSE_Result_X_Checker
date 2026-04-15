$ErrorActionPreference = "Stop"

$TaskName = "CBSE-Result-Checker"
schtasks /End /TN $TaskName 2>$null | Out-Null
Write-Output "CBSE checker stopped."
