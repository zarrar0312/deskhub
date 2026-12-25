@echo off
rem Session-only environment for Deskhub builds. Sets variables for this window only.
rem Does not touch Windows settings, the registry, or the permanent PATH.
set "PROJECT=%~dp0.."
for %%I in ("%PROJECT%") do set "PROJECT=%%~fI"
set "PATH=%PROJECT%\tools\node;%PROJECT%\node_modules\.bin;%PATH%"
set "npm_config_cache=%PROJECT%\.cache\npm"
set "ELECTRON_CACHE=%PROJECT%\.cache\electron"
set "ELECTRON_BUILDER_CACHE=%PROJECT%\.cache\electron-builder"
set "TEMP=%PROJECT%\.cache\temp"
set "TMP=%PROJECT%\.cache\temp"
set "npm_config_fund=false"
set "npm_config_update_notifier=false"
set "DISABLE_OPENCOLLECTIVE=1"
set "ADBLOCK=1"
echo [env] Project: %PROJECT%
for /f %%V in ('node --version') do echo [env] Node %%V (portable, from %PROJECT%\tools\node)
for /f %%V in ('npm --version') do echo [env] npm %%V
echo [env] Caches and temp are inside the project.
