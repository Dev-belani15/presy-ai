@echo off
title Stop Presy AI
cd /d "%~dp0"
echo Stopping Presy AI...

powershell -Command "try { Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/system/quit' -Method Post -TimeoutSec 2 -ErrorAction SilentlyContinue } catch {}"

for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8000 ^| findstr LISTENING') do (
    taskkill /f /pid %%a 2>nul
)

echo Presy AI has been stopped.
timeout /t 2 >nul
