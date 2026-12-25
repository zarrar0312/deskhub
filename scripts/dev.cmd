@echo off
rem Runs Deskhub in development mode with Vite live-reloading (data goes to dev-data\).
call "%~dp0env.cmd" || exit /b 1
cd /d "%~dp0.."
start "Deskhub-Vite" /b cmd /c "npm run dev:renderer -- --port 5179 --strictPort"
timeout /t 2 /nobreak >nul
set "DESKHUB_DEV_URL=http://localhost:5179"
call node_modules\.bin\electron.cmd .
