@echo off
title Add Presy AI Desktop App
cd /d "%~dp0"
echo ========================================================
echo   Adding Presy AI Desktop App to your Windows Desktop
echo ========================================================
echo.
powershell -ExecutionPolicy Bypass -File "%~dp0localchat\create_desktop_shortcut.ps1"
echo.
echo [DONE] Presy AI Desktop App has been added to your Desktop!
echo.
timeout /t 3
