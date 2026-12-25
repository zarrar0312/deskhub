@echo off
rem Produces the Windows installer and portable .exe in release\.
call "%~dp0env.cmd" || exit /b 1
cd /d "%~dp0.."
call npm test || exit /b 1
call npm run build:renderer || exit /b 1
call node_modules\.bin\electron-builder.cmd --win --x64
