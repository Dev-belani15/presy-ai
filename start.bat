@echo off
title Presy AI Desktop App
cd /d "%~dp0localchat"
echo Starting Presy AI Desktop App...
start "" pythonw.exe run_app.pyw
exit
