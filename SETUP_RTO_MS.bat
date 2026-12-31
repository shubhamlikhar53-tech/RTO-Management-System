@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title RTO-MS First Time Setup
 echo ================================================================
 echo   RTO-MS - First Time Laptop Setup
 echo ================================================================
where node >nul 2>&1 || (echo ERROR: Node.js 20.19+ required. Install from https://nodejs.org/ & pause & exit /b 1)
where py >nul 2>&1
if errorlevel 1 (where python >nul 2>&1 || (echo ERROR: Python 3.10+ required. Install from https://python.org/ & pause & exit /b 1) & set PY=python) else set PY=py -3
node -e "if(Number(process.versions.node.split('.')[0])<20)process.exit(1)" || (echo ERROR: Please install Node.js 20.19 or newer. & pause & exit /b 1)
%PY% -c "import sys; assert sys.version_info >= (3,10)" || (echo ERROR: Python 3.10+ required. & pause & exit /b 1)
if not exist data mkdir data
if not exist data\backups mkdir data\backups
if not exist .venv\Scripts\python.exe (%PY% -m venv .venv || (echo ERROR creating Python environment.&pause&exit /b 1))
echo [1/4] Installing Python packages...
.venv\Scripts\python.exe -m pip install --upgrade pip
.venv\Scripts\python.exe -m pip install --no-cache-dir -r requirements.txt
if errorlevel 1 (echo Python package installation failed. Check internet connection.&pause&exit /b 1)
echo [2/4] Installing Node packages...
if not exist node_modules\tsx\package.json call npm install --legacy-peer-deps --no-audit --no-fund
if errorlevel 1 (echo Node package installation failed. Check internet connection.&pause&exit /b 1)
if not exist .env (
 for /f %%S in (' .venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))" ') do set SECRET=%%S
 (echo SESSION_SECRET=%SECRET%&echo ADMIN_PASSCODE=) > .env
)
echo [3/4] Building application...
call npm run build
if errorlevel 1 (echo Build failed. Review errors above.&pause&exit /b 1)
echo [4/4] Creating desktop shortcut...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws=New-Object -ComObject WScript.Shell; $s=$ws.CreateShortcut([Environment]::GetFolderPath('Desktop')+'\RTO Management System.lnk'); $s.TargetPath='%~dp0START_RTO_MS.bat'; $s.WorkingDirectory='%~dp0'; $s.IconLocation='%~dp0assets\rto.ico'; $s.Description='Launch RTO Management System'; $s.Save()"
echo.
echo SETUP COMPLETE! Desktop par RTO Management System icon aa gaya hai.
echo Ab icon par double-click karke app chala sakte ho.
pause
