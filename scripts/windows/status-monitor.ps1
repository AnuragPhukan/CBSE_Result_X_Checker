$ErrorActionPreference = "Stop"

$TaskName = "CBSE-Result-Checker"
schtasks /Query /TN $TaskName /V /FO LIST
