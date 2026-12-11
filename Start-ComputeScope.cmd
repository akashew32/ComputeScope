@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 LTS, then reopen this launcher.
  pause
  exit /b 1
)
if not exist node_modules (
  call npm ci
  if errorlevel 1 (pause & exit /b 1)
)
if not exist .env (
  echo First run: open a terminal here and run npm run demo:setup.
  echo Docker Desktop must be installed and running.
  pause
  exit /b 1
)
echo Open http://127.0.0.1:3000 after the server is ready.
call npm start
pause
