@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title RTO-MS Launcher
if not exist .venv\Scripts\python.exe (echo Pehle SETUP_RTO_MS.bat run karein.&pause&exit /b 1)
if not exist node_modules\tsx\package.json (echo Dependencies missing. Pehle SETUP_RTO_MS.bat run karein.&pause&exit /b 1)
set NODE_ENV=production
if exist data\.rto_ms.pids (call STOP_RTO_MS.bat >nul 2>&1)
start "RTO-MS Server" /min cmd /c "node_modules\.bin\tsx.cmd server.ts"
echo RTO-MS start ho raha hai. Browser khulne tak wait karein...
for /L %%I in (1,1,60) do (
 .venv\Scripts\python.exe -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:3006/api/health',timeout=1)" >nul 2>&1
 if not errorlevel 1 goto READY
 timeout /t 1 /nobreak >nul
)
echo Server start nahi hua. RTO-MS Server process check karein.
pause
exit /b 1
:READY
start "" "http://localhost:3006"
