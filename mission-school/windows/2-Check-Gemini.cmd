@echo off
setlocal
cd /d "%~dp0.."
set "NODE_OPTIONS="
set "NODE_PATH="
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" 2>nul
if errorlevel 1 (
  echo Install Node.js 24 or newer from https://nodejs.org/ first.
  pause
  exit /b 1
)
node integrations/local-demo.mjs smoke
if errorlevel 1 (
  pause
  exit /b 1
)
pause
