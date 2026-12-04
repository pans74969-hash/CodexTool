@echo off
cd /d "%~dp0"
set "HOST=127.0.0.1"
set "PORT=18866"
set "DATA_DIR=%~dp0data"
set "APP_ORIGIN="
set "SETUP_TOKEN="
set "LOCAL_SETUP_ONLY="
set "DISABLE_EVENTS="
set "TUNNEL_PORT="
where node >nul 2>&1
if not errorlevel 1 (
  node server.mjs
) else if exist "E:\Node\node.exe" (
  "E:\Node\node.exe" server.mjs
) else (
  echo Please install Node.js 24.12 or later, then run this file again.
)
pause
