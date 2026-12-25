@echo off
rem Runs all unit and integration tests. The full output is saved to .cache\temp\test-output.txt.
call "%~dp0env.cmd" || exit /b 1
cd /d "%~dp0.."
call npm test > .cache\temp\test-output.txt 2>&1
set RESULT=%ERRORLEVEL%
type .cache\temp\test-output.txt
exit /b %RESULT%
