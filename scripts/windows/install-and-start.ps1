$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectDir = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path

Set-Location $ProjectDir

if (!(Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
  Write-Output "Created .env from .env.example. Fill in your credentials before relying on the monitor."
}

npm install

if (!(Get-Command ollama -ErrorAction SilentlyContinue)) {
  Write-Output "Ollama is not installed. Install it manually from https://ollama.com/download/windows before using CAPTCHA_PROVIDER=ollama."
}
else {
  $models = ollama list
  if ($models -notmatch "^gemma4:latest") {
    ollama pull gemma4
  }
}

& (Join-Path $ScriptDir "start-monitor.ps1")
