@echo off
setlocal

set "SCRIPT_DIR=%~dp0"
for %%I in ("%SCRIPT_DIR%..") do set "PROJECT_DIR=%%~fI"
set "LOG_DIR=%PROJECT_DIR%\artifacts\logs"

if not exist "%LOG_DIR%" mkdir "%LOG_DIR%"

pushd "%PROJECT_DIR%"
where node >nul 2>nul
if errorlevel 1 (
  echo node not found 1>&2
  exit /b 1
)

node src\index.js >> "%LOG_DIR%\stdout.log" 2>> "%LOG_DIR%\stderr.log"
