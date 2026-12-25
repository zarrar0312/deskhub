@echo off
rem Deletes build output and caches that can be rebuilt. Never touches src, tests, docs or tools.
cd /d "%~dp0.."
if exist dist rmdir /s /q dist
if exist release rmdir /s /q release
if exist .cache\electron-builder rmdir /s /q .cache\electron-builder
if exist .cache\temp rmdir /s /q .cache\temp
mkdir .cache\temp
mkdir release
echo Cleaned dist, release and temporary caches.
