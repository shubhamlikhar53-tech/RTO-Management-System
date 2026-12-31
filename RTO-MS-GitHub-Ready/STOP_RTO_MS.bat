@echo off
cd /d "%~dp0"
title Stop RTO-MS
powershell -NoProfile -ExecutionPolicy Bypass -Command "$root=(Resolve-Path '.').Path.ToLower(); Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.ToLower().Contains($root) -and ($_.CommandLine -match 'server\.ts|uvicorn\s+backend.main:app') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
if exist data\.rto_ms.pids del /q data\.rto_ms.pids
echo RTO-MS stopped.
pause
