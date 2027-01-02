@echo off
pwsh.exe -NoProfile -File "%~dp0recover-admin.ps1"
if errorlevel 1 pause
